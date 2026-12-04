import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../lib/auth";
import { jsonNoCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (session?.role !== "OWNER" || !await hasPermission(session, "staff.manage")) {
    return jsonNoCors(
      { error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Chỉ Owner được khóa hoặc mở khóa tài khoản nhân viên." } },
      session ? 403 : 401,
    );
  }

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400);
  }
  if (typeof body.active !== "boolean") {
    return jsonNoCors({ error: { code: "INVALID_STATUS", message: "Thiếu trạng thái hoạt động hợp lệ." } }, 422);
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, active: true } });
  if (!target || target.role === "CUSTOMER") {
    return jsonNoCors({ error: { code: "STAFF_NOT_FOUND", message: "Không tìm thấy tài khoản nhân sự." } }, 404);
  }
  if (target.role === "OWNER") {
    return jsonNoCors({ error: { code: "OWNER_LOCK_BLOCKED", message: "Không thể khóa tài khoản Owner." } }, 403);
  }

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: {
          active: body.active,
          ...(!body.active ? { passwordSetupTokenHash: null, passwordSetupExpiresAt: null } : {}),
        },
      }),
      ...(!body.active ? [prisma.userSession.deleteMany({ where: { userId: id } })] : []),
      prisma.auditLog.create({
        data: {
          actorId: session.id,
          action: body.active ? "staff.unlocked" : "staff.locked",
          entity: "User",
          entityId: id,
          details: { targetEmail: target.email, active: body.active },
        },
      }),
    ]);
    return jsonNoCors({ user: { id, active: body.active } });
  } catch {
    return jsonNoCors({ error: { code: "STAFF_UPDATE_FAILED", message: "Chưa thể cập nhật trạng thái nhân sự." } }, 503);
  }
}
