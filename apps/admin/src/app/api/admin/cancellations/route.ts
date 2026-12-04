import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "orders.cancel.review")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem yêu cầu hủy." } }, session ? 403 : 401);
  try { return jsonNoCors({ requests: await prisma.cancelRequest.findMany({ include: { order: { include: { payment: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) }); }
  catch { return jsonNoCors({ error: { code: "CANCEL_REQUESTS_UNAVAILABLE", message: "Chưa thể tải yêu cầu hủy." } }, 503); }
}

export async function PATCH(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
  if (session.role !== "OWNER" || !await hasPermission(session, "orders.cancel.review")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Chỉ Owner được duyệt hoặc từ chối yêu cầu hủy." } }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const id = typeof body.id === "string" ? body.id : "";
  const status = body.status;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  if (!id || !["APPROVED", "REJECTED"].includes(String(status)) || note.length < 4) return jsonNoCors({ error: { code: "INVALID_CANCEL_REVIEW", message: "Chọn kết quả và ghi căn cứ xem xét tối thiểu 4 ký tự." } }, 422);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const requestRow = await tx.cancelRequest.findUnique({ where: { id }, include: { order: { include: { items: { include: { fifoAllocations: true } }, payment: true } } } });
      if (!requestRow || requestRow.status !== "REQUESTED") throw new Error("CANCEL_REQUEST_NOT_OPEN");
      if (status === "APPROVED") {
        if (!["PENDING", "PACKING"].includes(requestRow.order.status)) throw new Error("ORDER_ALREADY_SHIPPED");
        for (const item of requestRow.order.items) {
          const allocated = item.fifoAllocations.reduce((sum, allocation) => sum + allocation.quantity, 0);
          if (allocated !== item.quantity) throw new Error("INVENTORY_TRACE_MISSING");
          for (const allocation of item.fifoAllocations) {
            await tx.stockLot.update({ where: { id: allocation.stockLotId }, data: { quantityRemaining: { increment: allocation.quantity } } });
            await tx.inventoryMovement.create({ data: { productId: item.productId, stockLotId: allocation.stockLotId, type: "RETURN", quantity: allocation.quantity, reason: `Hoàn tồn theo duyệt hủy ${requestRow.order.orderCode}`, reference: requestRow.order.orderCode, actorId: session.id } });
          }
          const currentProduct = await tx.product.findUnique({ where: { id: item.productId }, select: { soldCount: true } });
          const nextSoldCount = Math.max(0, (currentProduct?.soldCount ?? 0) - item.quantity);
          await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity }, soldCount: nextSoldCount, status: "IN_STOCK" } });
        }
        const changed = await tx.order.updateMany({ where: { id: requestRow.orderId, status: { in: ["PENDING", "PACKING"] } }, data: { status: "CANCELLED" } });
        if (changed.count !== 1) throw new Error("ORDER_ALREADY_SHIPPED");
        await tx.orderStatusHistory.create({ data: { orderId: requestRow.orderId, actorId: session.id, fromStatus: requestRow.order.status, toStatus: "CANCELLED", note: "Đơn hàng đã được duyệt hủy" } });
      }
      const updated = await tx.cancelRequest.update({ where: { id }, data: { status: status as "APPROVED" | "REJECTED", reviewerId: session.id, reviewNote: note } });
      await tx.auditLog.create({ data: { actorId: session.id, action: `order.cancel.${String(status).toLowerCase()}`, entity: "CancelRequest", entityId: id, requestId: request.headers.get("x-request-id"), details: { orderId: requestRow.orderId, paymentStatus: requestRow.order.payment?.status } } });
      return updated;
    }, { isolationLevel: "Serializable" });
    return jsonNoCors({ cancelRequest: result, paymentNote: "Trạng thái thanh toán không tự thay đổi; khoản đã thu cần được đối soát/hoàn riêng." });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CANCEL_REVIEW_FAILED";
    const known: Record<string, [number, string]> = {
      CANCEL_REQUEST_NOT_OPEN: [409, "Yêu cầu hủy không còn chờ xem xét."],
      ORDER_ALREADY_SHIPPED: [409, "Đơn đã chuyển sang giao hàng nên không thể duyệt hủy."],
      INVENTORY_TRACE_MISSING: [409, "Không đủ truy vết lô FIFO để hoàn tồn an toàn."],
    };
    const failure = known[code];
    return failure ? jsonNoCors({ error: { code, message: failure[1] } }, failure[0]) : jsonNoCors({ error: { code: "CANCEL_REVIEW_FAILED", message: "Chưa thể xử lý yêu cầu hủy." } }, 503);
  }
}
