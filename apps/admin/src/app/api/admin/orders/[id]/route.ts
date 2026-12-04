import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../lib/auth";
import { jsonNoCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

const PUBLIC_TRANSITION_NOTES: Record<"PACKING" | "SHIPPING" | "DELIVERED", string> = {
  PACKING: "Đơn hàng đang được chuẩn bị",
  SHIPPING: "Đơn hàng đã bàn giao đơn vị vận chuyển",
  DELIVERED: "Đơn hàng đã được giao thành công",
};

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const target = body.status;
  const permission = target === "PACKING" || target === "SHIPPING" ? "orders.status.shipping" : target === "DELIVERED" ? "orders.status.delivered" : "";
  if (!permission || !await hasPermission(session, permission)) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền cho thao tác này." } }, 403);
  if ((body.carrier !== undefined && (typeof body.carrier !== "string" || body.carrier.length > 100)) || (body.trackingCode !== undefined && (typeof body.trackingCode !== "string" || body.trackingCode.length > 100)) || (body.internalNote !== undefined && (typeof body.internalNote !== "string" || body.internalNote.length > 1000))) return jsonNoCors({ error: { code: "INVALID_UPDATE", message: "Thông tin vận chuyển hoặc ghi chú không hợp lệ." } }, 422);
  const nextStatus = target as "PACKING" | "SHIPPING" | "DELIVERED";
  const expected = nextStatus === "PACKING" ? "PENDING" : nextStatus === "SHIPPING" ? "PACKING" : "SHIPPING";
  const isOwner = session.role === "OWNER";
  try {
    const result = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({ where: { id, status: expected }, data: {
        status: nextStatus,
        ...(typeof body.carrier === "string" ? { carrier: body.carrier.trim() || null } : {}),
        ...(typeof body.trackingCode === "string" ? { trackingCode: body.trackingCode.trim() || null } : {}),
        ...(typeof body.internalNote === "string" ? { internalNote: body.internalNote.trim() || null } : {}),
      } });
      if (changed.count !== 1) throw new Error("INVALID_TRANSITION");
      await tx.orderStatusHistory.create({ data: { orderId: id, actorId: session.id, fromStatus: expected as "PENDING" | "PACKING" | "SHIPPING", toStatus: nextStatus, note: PUBLIC_TRANSITION_NOTES[nextStatus] } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "order.status.update", entity: "Order", entityId: id, requestId: request.headers.get("x-request-id"), details: { from: expected, to: nextStatus } } });
      return tx.order.findUnique({
        where: { id },
        include: {
          items: {
            select: {
              id: true,
              orderId: true,
              productId: true,
              sku: true,
              productName: true,
              productSlug: true,
              imageKey: true,
              productDataStatus: true,
              imageVerificationStatus: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
              createdAt: true,
              ...(isOwner ? { costOfGoods: true } : {}),
            },
          },
          payment: true,
          histories: { orderBy: { createdAt: "asc" } },
        },
      });
    });
    if (!result) return jsonNoCors({ error: { code: "ORDER_NOT_FOUND", message: "Không tìm thấy đơn hàng." } }, 404);
    return jsonNoCors({ order: result });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_TRANSITION") return jsonNoCors({ error: { code: "INVALID_TRANSITION", message: `Đơn chỉ được chuyển sang ${nextStatus} khi đang ở ${expected}.` } }, 409);
    return jsonNoCors({ error: { code: "ORDER_UPDATE_FAILED", message: "Chưa thể cập nhật đơn hàng." } }, 503);
  }
}
