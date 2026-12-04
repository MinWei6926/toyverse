import { jsonWithCors, corsHeaders } from "../../../../../lib/cors";
import { createSession, hashPassword, sessionCookie } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }

export async function POST(request: Request) {
  const limit = await checkRateLimitAsync("store-register", getClientIp(request), 12, 15 * 60_000);
  if (!limit.allowed) {
    const res = jsonWithCors(request, { error: { code: "RATE_LIMITED", message: "Bạn gửi yêu cầu đăng ký quá nhanh. Vui lòng thử lại sau ít phút." } }, 429);
    res.headers.set("Retry-After", String(limit.retryAfterSeconds));
    return res;
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const provinceName = typeof input.provinceName === "string" ? input.provinceName.trim() : "";
  const wardName = typeof input.wardName === "string" ? input.wardName.trim() : "";
  const streetAddress = typeof input.streetAddress === "string" ? input.streetAddress.trim() : "";
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 100 || !phone || !provinceName || !wardName || !streetAddress) {
    return jsonWithCors(request, { error: { code: "INVALID_REGISTRATION", message: "Kiểm tra lại họ tên, email, mật khẩu và địa chỉ bắt buộc." } }, 422);
  }
  const username = email.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 24) + "_" + crypto.randomUUID().slice(0, 6);
  try {
    const user = await prisma.user.create({ data: {
      email, username, name, phone, passwordHash: await hashPassword(password), role: "CUSTOMER",
      customer: { create: {
        provinceCode: typeof input.provinceCode === "string" ? input.provinceCode : null,
        provinceName, wardCode: typeof input.wardCode === "string" ? input.wardCode : null, wardName, streetAddress,
      } },
    } });
    const token = await createSession(user.id, user.role);
    const response = jsonWithCors(request, { user: { id: user.id, name: user.name, email: user.email, role: user.role } }, 201);
    response.headers.set("Set-Cookie", sessionCookie(token, user.role));
    return response;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return jsonWithCors(request, { error: { code: "ACCOUNT_EXISTS", message: "Email này đã được đăng ký." } }, 409);
    return jsonWithCors(request, { error: { code: "REGISTRATION_UNAVAILABLE", message: "Chưa thể tạo tài khoản lúc này." } }, 503);
  }
}
