import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export async function GET(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "orders.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: session ? "Bạn chưa được cấp quyền xem đơn hàng." : "Vui lòng đăng nhập Admin." } }, session ? 403 : 401);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const status = url.searchParams.get("status");
  const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page")) || 1));
  const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get("pageSize")) || 25));
  const isOwner = session!.role === "OWNER";
  try {
    const where = {
      ...(status && ["PENDING", "PACKING", "SHIPPING", "DELIVERED", "COMPLETED", "CANCELLED", "DELIVERY_FAILED"].includes(status) ? { status: status as never } : {}),
      ...(q ? { OR: [{ orderCode: { contains: q, mode: "insensitive" as const } }, { recipientName: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] } : {}),
    };
    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        include: {
          items: {
            select: {
              id: true,
              orderId: true,
              productId: true,
              sku: true,
              productName: true,
              productSlug: true,
              imageKey: true,
              productDataStatus: true,
              imageVerificationStatus: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
              createdAt: true,
              ...(isOwner ? { costOfGoods: true } : {}),
            },
          },
          payment: true,
          histories: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.order.count({ where }),
    ]);
    return jsonNoCors({ orders, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch { return jsonNoCors({ error: { code: "ORDERS_UNAVAILABLE", message: "Chưa thể tải đơn hàng." } }, 503); }
}
