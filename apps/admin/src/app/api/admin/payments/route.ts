import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export async function GET(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "payments.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem thanh toán." } }, session ? 403 : 401);
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  try {
    const payments = await prisma.payment.findMany({ where: status && ["PENDING", "PAID", "FAILED", "REFUNDED"].includes(status) ? { status: status as never } : {}, include: { order: { select: { id: true, orderCode: true, recipientName: true, phone: true, total: true, status: true, createdAt: true } }, reconciliations: { orderBy: { createdAt: "desc" }, take: 5 } }, orderBy: { createdAt: "desc" }, take: 100 });
    return jsonNoCors({ payments });
  } catch { return jsonNoCors({ error: { code: "PAYMENTS_UNAVAILABLE", message: "Chưa thể tải danh sách thanh toán." } }, 503); }
}
