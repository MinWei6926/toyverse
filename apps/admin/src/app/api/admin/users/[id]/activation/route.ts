import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../../lib/auth";
import { activationUrl, createPasswordSetupToken } from "../../../../../../lib/password-setup";
import { jsonNoCors } from "../../../../../../lib/cors";
import { prisma } from "../../../../../../lib/prisma";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (session?.role !== "OWNER" || !await hasPermission(session, "staff.manage")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Chỉ Owner được phát hành liên kết thiết lập mật khẩu." } }, session ? 403 : 401);
  const { id } = await context.params;
  let body: Record<string, unknown> = {};
  try { body = (await request.json()) as Record<string, unknown>; } catch { body = {}; }
  const isReset = body.reset === true;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, passwordHash: true, passwordSetupRequired: true, active: true } });
  if (!user || !user.active) return jsonNoCors({ error: { code: "USER_NOT_FOUND", message: "Không tìm thấy tài khoản đang hoạt động." } }, 404);
  if (user.role === "OWNER") return jsonNoCors({ error: { code: "OWNER_RESET_BLOCKED", message: "Không thể phát hành liên kết đặt lại Owner từ màn hình này." } }, 403);
  if (user.passwordHash && !user.passwordSetupRequired && !isReset) return jsonNoCors({ error: { code: "PASSWORD_ALREADY_SET", message: "Tài khoản đã có mật khẩu. Hãy dùng thao tác đặt lại mật khẩu nếu cần cấp liên kết mới." } }, 409);
  const issued = createPasswordSetupToken();
  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: {
          ...(isReset ? { passwordHash: null } : {}),
          passwordSetupRequired: true,
          passwordSetupTokenHash: issued.tokenHash,
          passwordSetupExpiresAt: issued.expiresAt,
        },
      }),
      prisma.userSession.deleteMany({ where: { userId: id } }),
      prisma.auditLog.create({
        data: {
          actorId: session.id,
          action: isReset ? "account.password_reset_link_issued" : "account.password_setup_link_issued",
          entity: "User",
          entityId: id,
          details: { targetEmail: user.email, expiresAt: issued.expiresAt.toISOString(), reset: isReset },
        },
      }),
    ]);
    return jsonNoCors({ activationUrl: activationUrl(request, issued.token), expiresAt: issued.expiresAt.toISOString(), oneTime: true, reset: isReset });
  } catch { return jsonNoCors({ error: { code: "ACTIVATION_ISSUE_FAILED", message: "Chưa thể phát hành liên kết thiết lập mật khẩu." } }, 503); }
}
