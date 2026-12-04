import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

const permissions = [
  "dashboard.read", "orders.read", "orders.status.shipping", "orders.status.delivered", "orders.cancel.review", "orders.return.review",
  "customers.read", "customers.update", "payments.read", "payments.reconcile", "refunds.read", "refunds.approve", "refunds.mark_completed",
  "products.read", "prices.read", "purchasing.read", "finance.read", "settings.read",
  "inventory.read", "inventory.receive", "inventory.adjust", "inventory.issue", "inventory.return_receive", "support.read", "support.respond",
  "staff.read", "staff.manage", "roles.read", "roles.manage", "audit.read",
];

export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "roles.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem vai trò." } }, session ? 403 : 401);
  try {
    const [roles, staff, permissionRows] = await prisma.$transaction([
      prisma.role.findMany({
        include: {
          permissions: { where: { permission: { key: { in: permissions } } }, include: { permission: true } },
          assignments: { include: { user: { select: { id: true, name: true, email: true, active: true } } } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        where: { role: { in: ["OWNER", "ADMIN", "STAFF"] } },
        select: { id: true, name: true, email: true, active: true, role: true, passwordSetupRequired: true, userRoles: { include: { role: { select: { id: true, key: true, name: true } } } } },
        orderBy: { name: "asc" },
      }),
      prisma.permission.findMany({ where: { key: { in: permissions } }, orderBy: { key: "asc" } }),
    ]);
    return jsonNoCors({ roles, staff, permissions: permissionRows.length ? permissionRows : permissions.map((key) => ({ key, label: key })) });
  } catch { return jsonNoCors({ error: { code: "ROLES_UNAVAILABLE", message: "Chưa thể tải vai trò." } }, 503); }
}

export async function POST(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (session?.role !== "OWNER") return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Chỉ Owner được tạo hoặc sửa bộ quyền vai trò." } }, session ? 403 : 401);
  if (!await hasPermission(session, "roles.manage")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền quản lý vai trò." } }, session ? 403 : 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const key = typeof input.key === "string" ? input.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 40) : "";
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const keys = Array.isArray(input.permissions) ? input.permissions.filter((value): value is string => typeof value === "string" && permissions.includes(value)) : [];
  if (!key || name.length < 2) return jsonNoCors({ error: { code: "INVALID_ROLE", message: "Nhập mã vai trò và tên hợp lệ." } }, 422);
  try {
    const role = await prisma.$transaction(async (tx) => {
      const created = await tx.role.create({ data: { key, name } });
      for (const perm of keys) await tx.permission.upsert({ where: { key: perm }, create: { key: perm, label: perm }, update: {} });
      const records = await tx.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
      if (records.length) await tx.rolePermission.createMany({ data: records.map(({ id }) => ({ roleId: created.id, permissionId: id })), skipDuplicates: true });
      await tx.auditLog.create({ data: { actorId: session!.id, action: "roles.create", entity: "Role", entityId: created.id, details: { key, permissions: keys } } });
      return tx.role.findUnique({ where: { id: created.id }, include: { permissions: { include: { permission: true } } } });
    });
    return jsonNoCors({ role }, 201);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return jsonNoCors({ error: { code: "ROLE_EXISTS", message: "Mã vai trò đã tồn tại." } }, 409);
    return jsonNoCors({ error: { code: "ROLE_CREATE_FAILED", message: "Chưa thể tạo vai trò." } }, 503);
  }
}
