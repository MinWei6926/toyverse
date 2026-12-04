import { prisma } from "./prisma";
import type { Prisma } from "../generated/prisma/client";

export const orderLifecycle = [
  ["PENDING", "Chờ xử lý"],
  ["PACKING", "Đang chuẩn bị"],
  ["SHIPPING", "Đang giao"],
  ["DELIVERED", "Đã giao"],
  ["COMPLETED", "Hoàn tất"],
  ["CANCELLED", "Đã hủy"],
  ["DELIVERY_FAILED", "Giao không thành công"],
] as const;

const nonFixtureOrderWhere: Prisma.OrderWhereInput = {
  OR: [
    { customerNote: null },
    { NOT: { customerNote: { startsWith: "SAMPLE_FIXTURE" } } },
  ],
};

type DashboardOrder = {
  orderCode: string;
  recipientName: string;
  status: string;
  total: number;
  createdAt: Date;
  payment?: { method: string; status: string } | null;
};

type ChartPoint = { date: string; label: string; orderCount: number; orderValueVND: number; revenueVND: number };

const vnDateKeyFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const vnLabelFormatter = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

function toVnDateKey(date: Date): string {
  return vnDateKeyFormatter.format(date);
}

function emptyChart(): ChartPoint[] {
  const now = new Date();
  const points: ChartPoint[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = toVnDateKey(date);
    points.push({ date: key, label: vnLabelFormatter.format(date), orderCount: 0, orderValueVND: 0, revenueVND: 0 });
  }
  return points;
}

function indexChart(points: ChartPoint[]) { return new Map(points.map((point) => [point.date, point])); }

async function recentOwnerOrders() {
  return prisma.order.findMany({
    where: nonFixtureOrderWhere,
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { orderCode: true, recipientName: true, status: true, total: true, createdAt: true, payment: { select: { method: true, status: true } } },
  });
}

async function recentSalesOrders() {
  return prisma.order.findMany({
    where: nonFixtureOrderWhere,
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { orderCode: true, recipientName: true, status: true, total: true, createdAt: true },
  });
}

function startOfWindow() {
  const todayVnKey = toVnDateKey(new Date());
  const todayMidnightVn = new Date(`${todayVnKey}T00:00:00+07:00`);
  return new Date(todayMidnightVn.getTime() - 13 * 24 * 60 * 60 * 1000);
}

async function statusCounts() {
  const grouped = await prisma.order.groupBy({ by: ["status"], where: nonFixtureOrderWhere, _count: { _all: true } });
  const counts: Record<string, number> = Object.fromEntries(orderLifecycle.map(([status]) => [status, 0]));
  for (const item of grouped) counts[item.status] = item._count._all;
  return counts;
}

export async function getOwnerDashboardData() {
  const start = startOfWindow();
  const finalizedOrderWhere: Prisma.OrderWhereInput = {
    AND: [
      nonFixtureOrderWhere,
      { status: { in: ["DELIVERED", "COMPLETED"] } },
      { payment: { is: { status: "PAID" as const } } },
    ],
  };
  const [
    orderCount, ordersWindow, orders, statuses, saleSummaryRows, partialRefundSum, windowSaleItems, pendingBank, pendingCod,
    productCount, outOfStockCount, unverifiedProductCount, lotCount, unconfirmedLots,
    lowLots, pendingCancellations, openReturns, pendingRefunds, openTickets,
    activeStaffCount, inactiveStaffCount, staff, audit,
    sampleOrderCount,
  ] = await Promise.all([
    prisma.order.count({ where: nonFixtureOrderWhere }),
    prisma.order.findMany({ where: { AND: [nonFixtureOrderWhere, { createdAt: { gte: start } }] }, select: { total: true, createdAt: true } }),
    recentOwnerOrders(),
    statusCounts(),
    prisma.$queryRaw<Array<{ item_count: number; revenue_vnd: string | null; cogs_vnd: string | null; unconfirmed_count: number }>>`
      SELECT
        COUNT(oi.id)::int AS item_count,
        COALESCE(SUM(oi."lineTotal"), 0)::text AS revenue_vnd,
        COALESCE(SUM(oi."costOfGoods"), 0)::text AS cogs_vnd,
        COUNT(oi.id) FILTER (
          WHERE oi."costOfGoods" IS NULL
            OR NOT EXISTS (SELECT 1 FROM "FifoAllocation" fa WHERE fa."orderItemId" = oi.id)
            OR EXISTS (
              SELECT 1 FROM "FifoAllocation" fa
              JOIN "StockLot" sl ON sl.id = fa."stockLotId"
              WHERE fa."orderItemId" = oi.id
                AND (sl."costConfirmedAt" IS NULL OR sl."sourceDocumentReference" IS NULL OR sl."sourceDocumentReference" LIKE 'SAMPLE-%')
            )
        )::int AS unconfirmed_count
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId"
      JOIN "Payment" p ON p."orderId" = o.id
      WHERE o.status IN ('DELIVERED', 'COMPLETED')
        AND p.status = 'PAID'
        AND (o."customerNote" IS NULL OR o."customerNote" NOT LIKE 'SAMPLE_FIXTURE%')
    `,
    prisma.refund.aggregate({
      where: {
        status: "COMPLETED",
        payment: { status: "PAID", order: finalizedOrderWhere },
      },
      _sum: { amount: true },
    }),
    prisma.orderItem.findMany({ where: { order: { is: finalizedOrderWhere }, createdAt: { gte: start } }, select: { lineTotal: true, createdAt: true } }),
    prisma.payment.count({ where: { status: "PENDING", method: "BANK", order: { AND: [nonFixtureOrderWhere, { status: { notIn: ["CANCELLED", "DELIVERY_FAILED"] } }] } } }),
    prisma.payment.count({ where: { status: "PENDING", method: "COD", order: { AND: [nonFixtureOrderWhere, { status: { notIn: ["CANCELLED", "DELIVERY_FAILED"] } }] } } }),
    prisma.product.count(),
    prisma.product.count({ where: { OR: [{ stock: { lte: 0 } }, { status: "OUT_OF_STOCK" }] } }),
    prisma.product.count({ where: { OR: [{ dataStatus: "SAMPLE_UNVERIFIED" }, { imageStatus: "UNVERIFIED" }] } }),
    prisma.stockLot.count(),
    prisma.stockLot.count({ where: { OR: [{ costConfirmedAt: null }, { sourceDocumentReference: null }, { sourceDocumentReference: { startsWith: "SAMPLE-" } }] } }),
    prisma.stockLot.findMany({ where: { quantityRemaining: { gt: 0 } }, orderBy: [{ quantityRemaining: "asc" }, { receivedAt: "asc" }], take: 6, select: { lotCode: true, quantityRemaining: true, quantityReceived: true, unitCost: true, costConfirmedAt: true, sourceDocumentReference: true, product: { select: { sku: true, name: true } } } }),
    prisma.cancelRequest.count({ where: { status: "REQUESTED", order: nonFixtureOrderWhere } }),
    prisma.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "INSPECTED", "REFUND_PENDING"] }, order: nonFixtureOrderWhere } }),
    prisma.refund.count({ where: { status: "PENDING", returnRequest: { order: nonFixtureOrderWhere } } }),
    prisma.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, NOT: { message: { startsWith: "SAMPLE_FIXTURE" } } } }),
    prisma.user.count({ where: { role: { in: ["OWNER", "ADMIN", "STAFF"] }, active: true } }),
    prisma.user.count({ where: { role: { in: ["OWNER", "ADMIN", "STAFF"] }, active: false } }),
    prisma.user.findMany({ where: { role: { in: ["OWNER", "ADMIN", "STAFF"] } }, orderBy: [{ active: "desc" }, { name: "asc" }], take: 8, select: { name: true, email: true, role: true, active: true, userRoles: { select: { role: { select: { name: true } } } } } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { action: true, entity: true, entityId: true, createdAt: true, actor: { select: { name: true } } } }),
    prisma.order.count({ where: { customerNote: { startsWith: "SAMPLE_FIXTURE" } } }),
  ]);

  const points = emptyChart();
  const chart = indexChart(points);
  for (const order of ordersWindow) {
    const point = chart.get(toVnDateKey(order.createdAt));
    if (point) { point.orderCount += 1; point.orderValueVND += order.total; }
  }
  for (const item of windowSaleItems) {
    const point = chart.get(toVnDateKey(item.createdAt));
    if (point) {
      point.revenueVND += item.lineTotal;
    }
  }
  const summary = saleSummaryRows[0];
  const hasFinalizedItems = (summary?.item_count ?? 0) > 0;
  const allCostsConfirmed = hasFinalizedItems && (summary?.unconfirmed_count ?? 0) === 0;
  const completedRefundVND = partialRefundSum._sum.amount ?? 0;
  const revenueVND = hasFinalizedItems ? Math.max(0, Number(summary?.revenue_vnd ?? 0) - completedRefundVND) : null;
  const costOfGoodsVND = allCostsConfirmed ? Number(summary?.cogs_vnd ?? 0) : null;

  return {
    orderCount, orders: orders as DashboardOrder[], points, statuses, productCount, outOfStockCount, unverifiedProductCount,
    lotCount, unconfirmedLots, lowLots, pendingBank, pendingCod, pendingCancellations, openReturns, pendingRefunds,
    openTickets, activeStaffCount, inactiveStaffCount, staff, audit, sampleOrderCount,
    revenueVND, costOfGoodsVND, grossProfitVND: revenueVND !== null && costOfGoodsVND !== null ? revenueVND - costOfGoodsVND : null,
  };
}

export async function getSalesDashboardData() {
  const start = startOfWindow();
  const [orderCount, recent, windowOrders, statuses, customerCount, productCount, availableProducts, unavailableProducts, openTickets, supportTickets, sampleOrderCount] = await Promise.all([
    prisma.order.count({ where: nonFixtureOrderWhere }),
    recentSalesOrders(),
    prisma.order.findMany({ where: { AND: [nonFixtureOrderWhere, { createdAt: { gte: start } }] }, select: { orderCode: true, total: true, createdAt: true } }),
    statusCounts(),
    prisma.customer.count({ where: { user: { NOT: { name: { startsWith: "SAMPLE_FIXTURE" } } } } }),
    prisma.product.count(),
    prisma.product.findMany({ where: { stock: { gt: 0 }, status: "IN_STOCK" }, orderBy: [{ stock: "asc" }, { name: "asc" }], take: 8, select: { sku: true, name: true, stock: true, status: true, dataStatus: true } }),
    prisma.product.count({ where: { OR: [{ stock: { lte: 0 } }, { status: "OUT_OF_STOCK" }] } }),
    prisma.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, NOT: { message: { startsWith: "SAMPLE_FIXTURE" } } } }),
    prisma.supportTicket.findMany({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, NOT: { message: { startsWith: "SAMPLE_FIXTURE" } } }, orderBy: { createdAt: "desc" }, take: 6, select: { customerName: true, issue: true, orderReference: true, status: true, createdAt: true } }),
    prisma.order.count({ where: { customerNote: { startsWith: "SAMPLE_FIXTURE" } } }),
  ]);
  const points = emptyChart();
  const chart = indexChart(points);
  for (const order of windowOrders) {
    const point = chart.get(toVnDateKey(order.createdAt));
    if (point) { point.orderCount += 1; point.orderValueVND += order.total; }
  }
  return { orderCount, orders: recent as DashboardOrder[], points, statuses, customerCount, productCount, availableProducts, unavailableProducts, openTickets, supportTickets, sampleOrderCount };
}
