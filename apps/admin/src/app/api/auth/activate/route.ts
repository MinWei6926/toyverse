import { hashPassword } from "../../../../lib/auth";
import { jsonNoCors, primaryCustomerOrigin } from "../../../../lib/cors";
import { hashPasswordSetupToken } from "../../../../lib/password-setup";
import { prisma } from "../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limit = await checkRateLimitAsync("account-activate", getClientIp(request), 12, 15 * 60_000);
  if (!limit.allowed) {
    return jsonNoCors({ error: { code: "RATE_LIMITED", message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút." } }, 429, { "Retry-After": String(limit.retryAfterSeconds) });
  }
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (token.length < 32 || password.length < 8 || password.length > 100) return jsonNoCors({ error: { code: "INVALID_SETUP", message: "Liên kết hoặc mật khẩu chưa đạt yêu cầu; mật khẩu cần tối thiểu 8 ký tự." } }, 422);
  const tokenHash = hashPasswordSetupToken(token);
  try {
    const user = await prisma.user.findFirst({ where: { passwordSetupTokenHash: tokenHash, passwordSetupExpiresAt: { gt: new Date() }, passwordSetupRequired: true, active: true }, select: { id: true, email: true, name: true, role: true } });
    if (!user) return jsonNoCors({ error: { code: "SETUP_TOKEN_INVALID", message: "Liên kết đã hết hạn, đã dùng hoặc không hợp lệ. Hãy nhờ Owner phát hành liên kết mới." } }, 410);
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({ where: { id: user.id, passwordSetupTokenHash: tokenHash, passwordSetupExpiresAt: { gt: new Date() }, passwordSetupRequired: true }, data: { passwordHash, passwordSetupRequired: false, passwordSetupTokenHash: null, passwordSetupExpiresAt: null } });
      if (changed.count !== 1) throw new Error("SETUP_TOKEN_ALREADY_USED");
      await tx.userSession.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "account.password_activated", entity: "User", entityId: user.id, details: { email: user.email, role: user.role } } });
    });
    return jsonNoCors({ activated: true, user: { email: user.email, name: user.name, role: user.role }, loginUrl: user.role === "CUSTOMER" ? `${primaryCustomerOrigin()}/login` : "/login" });
  } catch { return jsonNoCors({ error: { code: "ACTIVATION_FAILED", message: "Chưa thể thiết lập mật khẩu. Liên kết có thể đã được dùng." } }, 503); }
}
