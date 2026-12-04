import { jsonNoCors } from "../../../../lib/cors";
import { ADMIN_COOKIE, createSession, hashPassword, sessionCookie, verifyPassword } from "../../../../lib/auth";
import { prisma } from "../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = await checkRateLimitAsync("admin-login-ip", ip, 20, 5 * 60_000);
  if (!ipLimit.allowed) {
    return jsonNoCors({ error: { code: "RATE_LIMITED", message: "Bạn thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ít phút." } }, 429, { "Retry-After": String(ipLimit.retryAfterSeconds) });
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!email || !password) return jsonNoCors({ error: { code: "INVALID_CREDENTIALS", message: "Email và mật khẩu là bắt buộc." } }, 422);
  const accountLimit = await checkRateLimitAsync("admin-login-acct", `${ip}:${email}`, 10, 5 * 60_000);
  if (!accountLimit.allowed) {
    return jsonNoCors({ error: { code: "RATE_LIMITED", message: "Bạn thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ít phút." } }, 429, { "Retry-After": String(accountLimit.retryAfterSeconds) });
  }
  try {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user && process.env.ADMIN_EMAIL?.trim().toLowerCase() === email && process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD === password) {
      // Bootstrap is only allowed for a truly empty user table. Existing customer or staff
      // accounts must never cause an environment credential to gain Owner access.
      const exists = await prisma.user.count();
      if (exists === 0) {
        if (password.length < 8) return jsonNoCors({ error: { code: "OWNER_BOOTSTRAP_PASSWORD_TOO_SHORT", message: "Mật khẩu Owner khởi tạo qua biến môi trường phải có ít nhất 8 ký tự." } }, 422);
        user = await prisma.user.create({ data: { email, username: `owner_${crypto.randomUUID().slice(0, 8)}`, name: "Chủ cửa hàng", passwordHash: await hashPassword(password), role: "OWNER" } });
      }
    }
    if (user?.active && user.role !== "CUSTOMER" && (user.passwordSetupRequired || !user.passwordHash)) return jsonNoCors({ error: { code: "PASSWORD_SETUP_REQUIRED", message: "Tài khoản chưa có mật khẩu. Hãy dùng liên kết kích hoạt một lần do Owner phát hành." } }, 409);
    if (!user || !user.active || user.role === "CUSTOMER" || !user.passwordHash || !await verifyPassword(password, user.passwordHash)) return jsonNoCors({ error: { code: "LOGIN_FAILED", message: "Thông tin đăng nhập không đúng hoặc tài khoản chưa được cấp quyền Admin." } }, 401);
    const token = await createSession(user.id, user.role);
    const response = jsonNoCors({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    response.headers.set("Set-Cookie", `${sessionCookie(token, user.role).replace("toyverse_admin_session", ADMIN_COOKIE)}`);
    return response;
  } catch { return jsonNoCors({ error: { code: "LOGIN_UNAVAILABLE", message: "Chưa thể đăng nhập Admin lúc này." } }, 503); }
}
