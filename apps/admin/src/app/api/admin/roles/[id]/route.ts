import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../lib/auth";
import { jsonNoCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";
const permissionKeys = ["dashboard.read","orders.read","orders.status.shipping","orders.status.delivered","orders.cancel.review","orders.return.review","customers.read","customers.update","payments.read","payments.reconcile","refunds.read","refunds.approve","refunds.mark_completed","products.read","prices.read","purchasing.read","finance.read","settings.read","inventory.read","inventory.receive","inventory.adjust","inventory.issue","inventory.return_receive","support.read","support.respond","staff.read","staff.manage","roles.read","roles.manage","audit.read"];
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (session?.role !== "OWNER") return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Chỉ Owner được sửa permission và gán vai trò." } }, session ? 403 : 401);
  if (!await hasPermission(session, "roles.manage")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền cập nhật vai trò." } }, session ? 403 : 401);
  const { id } = await context.params;
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const keys = Array.isArray(input.permissions) ? [...new Set(input.permissions.filter((key): key is string => typeof key === "string" && permissionKeys.includes(key)))] : null;
  const userIds = Array.isArray(input.userIds) ? [...new Set(input.userIds.filter((value): value is string => typeof value === "string"))] : null;
  if (!keys && !userIds) return jsonNoCors({ error: { code: "INVALID_ROLE_UPDATE", message: "Không có thay đổi hợp lệ." } }, 422);
  try {
    const role = await prisma.$transaction(async (tx) => {
      const current = await tx.role.findUnique({ where: { id } });
      if (!current) throw new Error("ROLE_NOT_FOUND");
      if (keys) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        for (const key of keys) await tx.permission.upsert({ where: { key }, create: { key, label: key }, update: {} });
        const records = await tx.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
        if (records.length) await tx.rolePermission.createMany({ data: records.map(({ id: permissionId }) => ({ roleId: id, permissionId })), skipDuplicates: true });
      }
      if (userIds) {
        const targetUsers = await tx.user.findMany({ where: { id: { in: userIds }, role: { in: ["ADMIN", "STAFF"] } }, select: { id: true } });
        await tx.userRoleAssignment.deleteMany({ where: { roleId: id, userId: { notIn: targetUsers.map((user) => user.id) } } });
        for (const user of targetUsers) await tx.userRoleAssignment.upsert({ where: { userId_roleId: { userId: user.id, roleId: id } }, create: { userId: user.id, roleId: id }, update: {} });
      }
      await tx.auditLog.create({ data: { actorId: session!.id, action: "roles.update", entity: "Role", entityId: id, details: { permissions: keys, userIds } } });
      return tx.role.findUnique({ where: { id }, include: { permissions: { include: { permission: true } }, assignments: { include: { user: { select: { id: true, name: true, email: true } } } } } });
    });
    return jsonNoCors({ role });
  } catch (error) {
    if (error instanceof Error && error.message === "ROLE_NOT_FOUND") return jsonNoCors({ error: { code: "ROLE_NOT_FOUND", message: "Không tìm thấy vai trò." } }, 404);
    return jsonNoCors({ error: { code: "ROLE_UPDATE_FAILED", message: "Chưa thể cập nhật vai trò." } }, 503);
  }
}
