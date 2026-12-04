import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "orders.return.review")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem đổi trả." } }, session ? 403 : 401);
  try { return jsonNoCors({ returns: await prisma.returnRequest.findMany({ include: { order: { select: { orderCode: true, total: true, status: true, phone: true } }, items: { include: { orderItem: { select: { sku: true, productName: true, unitPrice: true } } } }, refund: true }, orderBy: { createdAt: "desc" }, take: 100 }) }); }
  catch { return jsonNoCors({ error: { code: "RETURNS_UNAVAILABLE", message: "Chưa thể tải yêu cầu đổi trả." } }, 503); }
}
