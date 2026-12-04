import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
    if (!await hasPermission(session, "customers.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Không được cấp quyền xem khách hàng." } }, session ? 403 : 401);
    const customers = await prisma.customer.findMany({ include: { user: { select: { id: true, name: true, email: true, phone: true, createdAt: true, passwordSetupRequired: true, _count: { select: { orders: true } } } } }, orderBy: { createdAt: "desc" }, take: 200 });
    return jsonNoCors({ customers: customers.map(({ user, provinceName, wardName, streetAddress, createdAt }) => ({ id: user.id, name: user.name, email: user.email, phone: user.phone, orderCount: user._count.orders, provinceName, wardName, streetAddress, createdAt, passwordSetupRequired: user.passwordSetupRequired })) });
  } catch { return jsonNoCors({ error: { code: "CUSTOMERS_UNAVAILABLE", message: "Chưa thể tải danh sách khách hàng." } }, 503); }
}
