import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, findSession } from "../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }

export async function POST(request: Request) {
  const limit = await checkRateLimitAsync("store-support", getClientIp(request), 10, 15 * 60_000);
  if (!limit.allowed) {
    const res = jsonWithCors(request, { error: { code: "RATE_LIMITED", message: "Bạn gửi yêu cầu hỗ trợ quá nhanh. Vui lòng thử lại sau ít phút." } }, 429);
    res.headers.set("Retry-After", String(limit.retryAfterSeconds));
    return res;
  }
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const issue = typeof body.issue === "string" ? body.issue.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const orderReference = typeof body.orderReference === "string" ? body.orderReference.trim().slice(0, 120) : null;
  const addressText = typeof body.addressText === "string" ? body.addressText.trim().slice(0, 300) : null;
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[0-9+() .-]{9,20}$/.test(phone) || !issue || message.length < 10 || message.length > 3000) return jsonWithCors(request, { error: { code: "INVALID_SUPPORT_TICKET", message: "Kiểm tra các trường bắt buộc và nội dung từ 10 đến 3.000 ký tự." } }, 422);
  const session = await findSession((await cookies()).get(CUSTOMER_COOKIE)?.value, "CUSTOMER");
  try {
    const ticket = await prisma.supportTicket.create({ data: { userId: session?.id ?? null, customerName: name, email, phone, issue, message, orderReference, addressText } });
    return jsonWithCors(request, { ticket: { id: ticket.id, status: ticket.status, createdAt: ticket.createdAt }, message: "Yêu cầu đã được gửi đến bộ phận hỗ trợ." }, 201);
  } catch { return jsonWithCors(request, { error: { code: "SUPPORT_UNAVAILABLE", message: "Chưa thể lưu yêu cầu hỗ trợ. Vui lòng thử lại." } }, 503); }
}
