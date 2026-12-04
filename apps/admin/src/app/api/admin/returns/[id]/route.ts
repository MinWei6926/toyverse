import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../lib/auth";
import { jsonNoCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
  const { id } = await context.params;
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const action = input.action;
  if (action === "approve" || action === "reject") {
    if (!await hasPermission(session, "orders.return.review")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền xét duyệt." } }, 403);
    try {
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.returnRequest.findUnique({ where: { id } });
        if (!current) throw new Error("RETURN_NOT_FOUND");
        if (current.status !== "REQUESTED") throw new Error("INVALID_TRANSITION");
        const status = action === "approve" ? "APPROVED" : "REJECTED";
        const updated = await tx.returnRequest.update({ where: { id }, data: { status, actorId: session.id } });
        await tx.auditLog.create({ data: { actorId: session.id, action: `return.${action}`, entity: "ReturnRequest", entityId: id, details: { from: current.status, to: status } } });
        return updated;
      });
      return jsonNoCors({ returnRequest: result });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "RETURN_NOT_FOUND") return jsonNoCors({ error: { code, message: "Không tìm thấy yêu cầu." } }, 404);
      if (code === "INVALID_TRANSITION") return jsonNoCors({ error: { code, message: "Yêu cầu không còn ở trạng thái chờ xét duyệt." } }, 409);
      return jsonNoCors({ error: { code: "RETURN_REVIEW_FAILED", message: "Chưa thể cập nhật yêu cầu." } }, 503);
    }
  }
  if (action === "inspect") {
    if (!await hasPermission(session, "orders.return.review")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền kiểm tra hàng trả." } }, 403);
    if (!Array.isArray(input.items) || !input.items.length || input.items.length > 30) return jsonNoCors({ error: { code: "INVALID_INSPECTION", message: "Cần ít nhất một kết quả kiểm tra." } }, 422);
    const inspections: Array<{ orderItemId: string; receivedQuantity: number; restockable: boolean; condition: string; unitCost?: number; lotCode?: string; sourceDocumentReference?: string }> = [];
    for (const item of input.items) {
      if (!item || typeof item !== "object" || typeof item.orderItemId !== "string" || !Number.isInteger(item.receivedQuantity) || item.receivedQuantity < 0 || typeof item.restockable !== "boolean" || typeof item.condition !== "string" || item.condition.trim().length < 3) return jsonNoCors({ error: { code: "INVALID_INSPECTION", message: "Mỗi dòng cần số nhận thực tế, tình trạng và quyết định nhập lại." } }, 422);
      const restockQuantity = item.restockable && item.receivedQuantity > 0;
      if (restockQuantity && !await hasPermission(session, "inventory.return_receive")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền nhập lại hàng trả." } }, 403);
      const sourceDocumentReference = typeof item.sourceDocumentReference === "string" ? item.sourceDocumentReference.trim().slice(0, 160) : "";
      if (restockQuantity && (!Number.isInteger(item.unitCost) || Number(item.unitCost) < 0 || typeof item.lotCode !== "string" || item.lotCode.trim().length < 3 || sourceDocumentReference.length < 4 || sourceDocumentReference.toUpperCase().startsWith("SAMPLE-") || item.confirmUnitCost !== true)) return jsonNoCors({ error: { code: "INVALID_RESTOCK", message: "Nhập lại kho cần mã lô, chứng từ thật (không dùng tiền tố SAMPLE-) và xác nhận giá vốn cho từng dòng." } }, 422);
      inspections.push({ orderItemId: item.orderItemId, receivedQuantity: item.receivedQuantity, restockable: item.restockable, condition: item.condition.trim().slice(0, 300), unitCost: restockQuantity ? Number(item.unitCost) : undefined, lotCode: restockQuantity ? String(item.lotCode).trim() : undefined, sourceDocumentReference: restockQuantity ? sourceDocumentReference : undefined });
    }
    try {
      const result = await prisma.$transaction(async (tx) => {
        const record = await tx.returnRequest.findUnique({ where: { id }, include: { items: true } });
        if (!record) throw new Error("RETURN_NOT_FOUND");
        if (record.status !== "APPROVED") throw new Error("INVALID_TRANSITION");
        if (inspections.length !== record.items.length || new Set(inspections.map((entry) => entry.orderItemId)).size !== record.items.length) throw new Error("INSPECTION_INCOMPLETE");
        for (const entry of inspections) {
          const line = record.items.find((candidate) => candidate.orderItemId === entry.orderItemId);
          if (!line || entry.receivedQuantity > line.quantity) throw new Error("INVALID_INSPECTION");
          await tx.returnItem.update({ where: { id: line.id }, data: { receivedQuantity: entry.receivedQuantity, restockable: entry.restockable, inspectedCondition: entry.condition } });
          if (entry.restockable && entry.receivedQuantity > 0) {
            const orderItem = await tx.orderItem.findUniqueOrThrow({ where: { id: entry.orderItemId } });
            const lot = await tx.stockLot.create({ data: { productId: orderItem.productId, lotCode: entry.lotCode!, quantityReceived: entry.receivedQuantity, quantityRemaining: entry.receivedQuantity, unitCost: entry.unitCost!, sourceDocumentReference: entry.sourceDocumentReference!, costConfirmedAt: new Date(), costConfirmedById: session.id } });
            await tx.product.updateMany({ where: { id: orderItem.productId, status: "OUT_OF_STOCK" }, data: { status: "IN_STOCK" } });
            await tx.product.update({ where: { id: orderItem.productId }, data: { stock: { increment: entry.receivedQuantity } } });
            await tx.inventoryMovement.create({ data: { productId: orderItem.productId, stockLotId: lot.id, type: "RETURN", quantity: entry.receivedQuantity, reason: `Hàng trả ${record.id}; ${entry.condition}`, reference: entry.sourceDocumentReference, actorId: session.id, idempotencyKey: `return-${record.id}-${line.id}` } });
          }
        }
        const updated = await tx.returnRequest.update({ where: { id }, data: { status: "INSPECTED", actorId: session.id } });
        await tx.auditLog.create({ data: { actorId: session.id, action: "return.inspect", entity: "ReturnRequest", entityId: id, details: { inspectedLineCount: inspections.length, restockedLines: inspections.filter((entry) => entry.restockable && entry.receivedQuantity > 0).map((entry) => ({ orderItemId: entry.orderItemId, quantity: entry.receivedQuantity, lotCode: entry.lotCode, sourceDocumentReference: entry.sourceDocumentReference, unitCost: entry.unitCost, costConfirmed: true })) } } });
        return updated;
      }, { isolationLevel: "Serializable" });
      return jsonNoCors({ returnRequest: result });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "RETURN_NOT_FOUND") return jsonNoCors({ error: { code, message: "Không tìm thấy yêu cầu." } }, 404);
      if (code === "INVALID_TRANSITION") return jsonNoCors({ error: { code, message: "Chỉ kiểm tra sau khi yêu cầu đã được duyệt." } }, 409);
      if (code === "INVALID_INSPECTION") return jsonNoCors({ error: { code, message: "Số nhận vượt số đã duyệt hoặc sản phẩm không thuộc yêu cầu." } }, 422);
      if (code === "INSPECTION_INCOMPLETE") return jsonNoCors({ error: { code, message: "Cần kiểm tra đúng một lần cho từng dòng trong yêu cầu trước khi hoàn tất." } }, 422);
      return jsonNoCors({ error: { code: "INSPECTION_FAILED", message: "Chưa thể ghi kết quả kiểm tra." } }, 503);
    }
  }
  if (action === "request_refund") {
    if (!await hasPermission(session, "refunds.approve")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền duyệt hoàn tiền." } }, 403);
    const amount = input.amount;
    const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";
    const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
    if (!Number.isInteger(amount) || Number(amount) <= 0 || note.length < 4 || !/^[A-Za-z0-9_-]{12,100}$/.test(idempotencyKey)) return jsonNoCors({ error: { code: "INVALID_REFUND", message: "Nhập số tiền hoàn, căn cứ và mã chống gửi lặp hợp lệ." } }, 422);
    try {
      const result = await prisma.$transaction(async (tx) => {
        const record = await tx.returnRequest.findUnique({ where: { id }, include: { order: { include: { payment: true } } } });
        if (!record) throw new Error("RETURN_NOT_FOUND");
        if (record.status !== "INSPECTED" || !record.order.payment || record.order.payment.status !== "PAID") throw new Error("REFUND_NOT_READY");
        const done = await tx.refund.aggregate({ where: { paymentId: record.order.payment.id, status: { in: ["PENDING", "COMPLETED"] } }, _sum: { amount: true } });
        if ((done._sum.amount ?? 0) + Number(amount) > record.order.payment.amount) throw new Error("REFUND_LIMIT");
        const refund = await tx.refund.create({ data: { returnRequestId: id, paymentId: record.order.payment.id, amount: Number(amount), approvedById: session.id, idempotencyKey } });
        await tx.returnRequest.update({ where: { id }, data: { status: "REFUND_PENDING", actorId: session.id } });
        await tx.auditLog.create({ data: { actorId: session.id, action: "refund.approve", entity: "Refund", entityId: refund.id, details: { amount: Number(amount), note } } });
        return refund;
      }, { isolationLevel: "Serializable" });
      return jsonNoCors({ refund: result });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "RETURN_NOT_FOUND") return jsonNoCors({ error: { code, message: "Không tìm thấy yêu cầu." } }, 404);
      if (code === "REFUND_NOT_READY") return jsonNoCors({ error: { code, message: "Chỉ duyệt hoàn sau khi kiểm tra hàng và xác nhận payment đã thu." } }, 409);
      if (code === "REFUND_LIMIT") return jsonNoCors({ error: { code, message: "Tổng hoàn vượt số tiền đã thu." } }, 409);
      return jsonNoCors({ error: { code: "REFUND_CREATE_FAILED", message: "Chưa thể lập yêu cầu hoàn tiền." } }, 503);
    }
  }
  return jsonNoCors({ error: { code: "INVALID_ACTION", message: "Thao tác đổi trả không hợp lệ." } }, 422);
}
