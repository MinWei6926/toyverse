import { jsonWithCors, corsHeaders } from "../../../../../lib/cors";
import { createSession, sessionCookie, verifyPassword } from "../../../../../lib/auth";
import { prisma } from "../../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = await checkRateLimitAsync("store-login-ip", ip, 25, 5 * 60_000);
  if (!ipLimit.allowed) {
    const res = jsonWithCors(request, { error: { code: "RATE_LIMITED", message: "Bạn thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ít phút." } }, 429);
    res.headers.set("Retry-After", String(ipLimit.retryAfterSeconds));
    return res;
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const identifier = typeof input.identifier === "string" ? input.identifier.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!identifier || !password) return jsonWithCors(request, { error: { code: "INVALID_CREDENTIALS", message: "Email/tên đăng nhập và mật khẩu là bắt buộc." } }, 422);
  const acctLimit = await checkRateLimitAsync("store-login-acct", `${ip}:${identifier}`, 12, 5 * 60_000);
  if (!acctLimit.allowed) {
    const res = jsonWithCors(request, { error: { code: "RATE_LIMITED", message: "Bạn thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ít phút." } }, 429);
    res.headers.set("Retry-After", String(acctLimit.retryAfterSeconds));
    return res;
  }
  try {
    const user = await prisma.user.findFirst({ where: { OR: [{ email: identifier }, { username: identifier }], role: "CUSTOMER", active: true } });
    if (!user) return jsonWithCors(request, { error: { code: "LOGIN_FAILED", message: "Thông tin đăng nhập không đúng." } }, 401);
    if (user.passwordSetupRequired || !user.passwordHash) return jsonWithCors(request, { error: { code: "PASSWORD_SETUP_REQUIRED", message: "Tài khoản chưa thiết lập mật khẩu. Hãy dùng liên kết kích hoạt do cửa hàng cung cấp." } }, 409);
    if (!await verifyPassword(password, user.passwordHash)) return jsonWithCors(request, { error: { code: "LOGIN_FAILED", message: "Thông tin đăng nhập không đúng." } }, 401);
    const token = await createSession(user.id, user.role);
    const response = jsonWithCors(request, { user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    response.headers.set("Set-Cookie", sessionCookie(token, user.role));
    return response;
  } catch { return jsonWithCors(request, { error: { code: "LOGIN_UNAVAILABLE", message: "Chưa thể đăng nhập lúc này." } }, 503); }
}
