import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
    if (!await hasPermission(session, "audit.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Không được cấp quyền xem nhật ký." } }, session ? 403 : 401);
    const events = await prisma.auditLog.findMany({ include: { actor: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
    return jsonNoCors({ events });
  } catch { return jsonNoCors({ error: { code: "AUDIT_UNAVAILABLE", message: "Chưa thể tải nhật ký hoạt động." } }, 503); }
}
