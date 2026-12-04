import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, findSession } from "../../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";
export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(CUSTOMER_COOKIE)?.value, "CUSTOMER");
  if (!session) return jsonWithCors(request, { error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập." } }, 401);
  const { id } = await context.params;
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  if (input.action === "request_cancel") {
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (reason.length < 4 || reason.length > 500) return jsonWithCors(request, { error: { code: "INVALID_CANCEL_REQUEST", message: "Nêu lý do hủy từ 4 đến 500 ký tự." } }, 422);
    try {
      const order = await prisma.order.findFirst({ where: { id, userId: session.id }, select: { id: true, status: true } });
      if (!order || !["PENDING", "PACKING"].includes(order.status)) return jsonWithCors(request, { error: { code: "CANCEL_REQUEST_CLOSED", message: "Chỉ có thể gửi yêu cầu trước khi đơn chuyển sang đang giao." } }, 409);
      const cancelRequest = await prisma.cancelRequest.create({ data: { orderId: id, customerId: session.customer?.id ?? session.id, reason } });
      await prisma.auditLog.create({ data: { actorId: session.id, action: "order.cancel.request", entity: "CancelRequest", entityId: cancelRequest.id, requestId: request.headers.get("x-request-id") } });
      return jsonWithCors(request, { cancelRequest, message: "Yêu cầu hủy đã được gửi để cửa hàng xem xét." }, 201);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") return jsonWithCors(request, { error: { code: "CANCEL_REQUEST_EXISTS", message: "Đơn này đã có yêu cầu hủy." } }, 409);
      return jsonWithCors(request, { error: { code: "CANCEL_REQUEST_FAILED", message: "Chưa thể lưu yêu cầu hủy." } }, 503);
    }
  }
  if (input.action !== "confirm_received") return jsonWithCors(request, { error: { code: "INVALID_ACTION", message: "Thao tác không hợp lệ." } }, 422);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({ where: { id, userId: session.id, status: "DELIVERED" }, data: { status: "COMPLETED" } });
      if (!updated.count) throw new Error("ORDER_NOT_CONFIRMABLE");
      await tx.orderStatusHistory.create({ data: { orderId: id, actorId: session.id, fromStatus: "DELIVERED", toStatus: "COMPLETED", note: "Khách hàng xác nhận đã nhận hàng" } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "order.customer_confirm_received", entity: "Order", entityId: id, requestId: request.headers.get("x-request-id") } });
      return tx.order.findUnique({ where: { id }, select: { id: true, orderCode: true, status: true } });
    });
    return jsonWithCors(request, { order: result });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_CONFIRMABLE") return jsonWithCors(request, { error: { code: "ORDER_NOT_CONFIRMABLE", message: "Đơn không thuộc tài khoản hoặc chưa ở trạng thái đã giao." } }, 409);
    return jsonWithCors(request, { error: { code: "ORDER_UPDATE_FAILED", message: "Chưa thể cập nhật trạng thái đơn." } }, 503);
  }
}
