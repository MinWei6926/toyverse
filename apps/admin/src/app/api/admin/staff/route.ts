import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { activationUrl, createPasswordSetupToken } from "../../../../lib/password-setup";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
export async function POST(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
  if (!await hasPermission(session, "staff.manage")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền tạo tài khoản nhân viên." } }, 403);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const roleId = typeof input.roleId === "string" ? input.roleId : "";
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roleId) return jsonNoCors({ error: { code: "INVALID_STAFF", message: "Tên, email hợp lệ và vai trò là bắt buộc." } }, 422);
  try {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) return jsonNoCors({ error: { code: "ROLE_NOT_FOUND", message: "Không tìm thấy vai trò." } }, 404);
    if (session.role !== "OWNER") {
      const rolePermissions = await prisma.rolePermission.findMany({ where: { roleId }, include: { permission: true } });
      const granted = new Set(session.permissions);
      if (rolePermissions.some(({ permission }) => !granted.has(permission.key))) return jsonNoCors({ error: { code: "ROLE_ESCALATION_BLOCKED", message: "Không thể cấp cho nhân viên quyền vượt quyền của người tạo." } }, 403);
    }
    const issued = createPasswordSetupToken();
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { email, username: `${email.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 20)}_${crypto.randomUUID().slice(0, 6)}`, name, passwordHash: null, passwordSetupRequired: true, passwordSetupTokenHash: issued.tokenHash, passwordSetupExpiresAt: issued.expiresAt, role: "STAFF", userRoles: { create: { roleId } } }, select: { id: true, name: true, email: true, role: true, active: true, passwordSetupRequired: true } });
      await tx.auditLog.create({ data: { actorId: session!.id, action: "staff.create", entity: "User", entityId: created.id, details: { email, roleId, passwordSetupExpiresAt: issued.expiresAt.toISOString() } } });
      return created;
    });
    return jsonNoCors({ user, activationUrl: activationUrl(request, issued.token), expiresAt: issued.expiresAt.toISOString(), oneTime: true }, 201);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return jsonNoCors({ error: { code: "ACCOUNT_EXISTS", message: "Email đã được sử dụng." } }, 409);
    return jsonNoCors({ error: { code: "STAFF_CREATE_FAILED", message: "Chưa thể tạo tài khoản nhân viên." } }, 503);
  }
}
