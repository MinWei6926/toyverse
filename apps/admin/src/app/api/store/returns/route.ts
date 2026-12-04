import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, findSession } from "../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }

export async function POST(request: Request) {
  const session = await findSession((await cookies()).get(CUSTOMER_COOKIE)?.value, "CUSTOMER");
  if (!session?.customer) return jsonWithCors(request, { error: { code: session ? "CUSTOMER_PROFILE_MISSING" : "UNAUTHENTICATED", message: "Đăng nhập để gửi yêu cầu đổi trả." } }, session ? 409 : 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const orderId = typeof input.orderId === "string" ? input.orderId : "";
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 120) : "";
  const customerNote = typeof input.note === "string" ? input.note.trim().slice(0, 1000) : null;
  const items = input.items;
  if (!orderId || reason.length < 3 || !Array.isArray(items) || !items.length || items.length > 30) return jsonWithCors(request, { error: { code: "INVALID_RETURN", message: "Chọn đơn hàng, lý do và sản phẩm cần yêu cầu đổi trả." } }, 422);
  try {
    const order = await prisma.order.findFirst({ where: { id: orderId, userId: session.id }, include: { items: true } });
    if (!order) return jsonWithCors(request, { error: { code: "ORDER_NOT_FOUND", message: "Không tìm thấy đơn hàng thuộc tài khoản này." } }, 404);
    if (!["DELIVERED", "COMPLETED"].includes(order.status)) return jsonWithCors(request, { error: { code: "ORDER_NOT_RETURNABLE", message: "Chỉ có thể gửi yêu cầu sau khi đơn đã giao." } }, 409);
    const normalized: Array<{ orderItemId: string; quantity: number }> = [];
    const seenItems = new Set<string>();
    for (const value of items) {
      if (!value || typeof value !== "object" || typeof value.orderItemId !== "string" || !Number.isInteger(value.quantity) || value.quantity < 1) return jsonWithCors(request, { error: { code: "INVALID_RETURN_ITEM", message: "Sản phẩm hoặc số lượng không hợp lệ." } }, 422);
      const line = order.items.find((item) => item.id === value.orderItemId);
      if (!line || value.quantity > line.quantity || seenItems.has(line.id)) return jsonWithCors(request, { error: { code: "INVALID_RETURN_ITEM", message: "Sản phẩm phải thuộc đơn, không lặp dòng và không vượt số đã mua." } }, 422);
      seenItems.add(line.id);
      normalized.push({ orderItemId: line.id, quantity: value.quantity });
    }
    const result = await prisma.$transaction(async (tx) => {
      const active = await tx.returnRequest.findFirst({ where: { orderId, status: { in: ["REQUESTED", "APPROVED", "RECEIVED", "INSPECTED", "REFUND_PENDING"] } } });
      if (active) throw new Error("RETURN_ALREADY_OPEN");
      const created = await tx.returnRequest.create({ data: { orderId, customerId: session.customer!.id, reason, customerNote, items: { create: normalized } } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "return.request", entity: "ReturnRequest", entityId: created.id, requestId: request.headers.get("x-request-id"), details: { orderId, reason, itemCount: normalized.length } } });
      return created;
    });
    return jsonWithCors(request, { returnRequest: result, message: "Yêu cầu đã được gửi để cửa hàng xem xét. Chưa có kết luận hoặc hoàn tiền." }, 201);
  } catch (error) {
    if (error instanceof Error && error.message === "RETURN_ALREADY_OPEN") return jsonWithCors(request, { error: { code: "RETURN_ALREADY_OPEN", message: "Đơn đã có yêu cầu đổi trả đang xử lý." } }, 409);
    return jsonWithCors(request, { error: { code: "RETURN_UNAVAILABLE", message: "Chưa thể tạo yêu cầu đổi trả." } }, 503);
  }
}
