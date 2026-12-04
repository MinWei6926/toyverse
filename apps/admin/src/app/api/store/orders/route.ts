import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, findSession } from "../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
import { createTransferInstructions, getTransferAccount } from "../../../../lib/transfer-payment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const FREE_SHIPPING_THRESHOLD = 999_000;
const STANDARD_SHIPPING_FEE = 30_000;
const money = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } }, 400); }
  const rawItems = body.items;
  const address = body.shippingAddress && typeof body.shippingAddress === "object" ? body.shippingAddress as Record<string, unknown> : {};
  const recipientName = typeof address.recipientName === "string" ? address.recipientName.trim() : "";
  const phone = typeof address.phone === "string" ? address.phone.trim() : "";
  const provinceName = typeof address.provinceName === "string" ? address.provinceName.trim() : "";
  const wardName = typeof address.wardName === "string" ? address.wardName.trim() : "";
  const streetAddress = typeof address.streetAddress === "string" ? address.streetAddress.trim() : "";
  const email = typeof address.email === "string" && address.email.trim() ? address.email.trim().toLowerCase() : null;
  const paymentMethod = body.paymentMethod;
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? (typeof body.idempotencyKey === "string" ? body.idempotencyKey : "");
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 30 ||
      !/^[A-Za-z0-9_-]{12,100}$/.test(idempotencyKey) ||
      recipientName.length < 2 || !/^[0-9+() .-]{9,20}$/.test(phone) || !provinceName || !wardName || !streetAddress ||
      (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !["COD", "BANK"].includes(String(paymentMethod))) {
    return jsonWithCors(request, { error: { code: "INVALID_ORDER", message: "Kiểm tra lại sản phẩm, mã gửi lặp, địa chỉ, số điện thoại và phương thức thanh toán." } }, 422);
  }
  const quantities = new Map<string, number>();
  for (const line of rawItems) {
    if (!line || typeof line !== "object" || typeof line.sku !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(line.sku) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      return jsonWithCors(request, { error: { code: "INVALID_ITEM", message: "SKU hoặc số lượng không hợp lệ." } }, 422);
    }
    quantities.set(line.sku, (quantities.get(line.sku) ?? 0) + line.quantity);
  }
  if ([...quantities.values()].some((quantity) => quantity > 99)) return jsonWithCors(request, { error: { code: "QUANTITY_LIMIT", message: "Mỗi SKU tối đa 99 sản phẩm." } }, 422);

  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  const customerSession = await findSession(token, "CUSTOMER");
  try {
    const existing = await prisma.order.findUnique({ where: { idempotencyKey }, include: { payment: true } });
    if (existing) {
      if ((existing.userId ?? null) !== (customerSession?.id ?? null)) return jsonWithCors(request, { error: { code: "IDEMPOTENCY_KEY_CONFLICT", message: "Mã gửi lặp đã được dùng cho một phiên đặt hàng khác." } }, 409);
      return jsonWithCors(request, { order: { id: existing.id, orderCode: existing.orderCode, status: existing.status, paymentMethod: existing.payment?.method, paymentStatus: existing.payment?.status, total: existing.total, ...(existing.payment?.method === "BANK" ? { transfer: createTransferInstructions(existing) } : {}) }, replayed: true }, 200);
    }
    if (paymentMethod === "BANK" && !getTransferAccount()) {
      return jsonWithCors(request, { error: { code: "TRANSFER_CONFIGURATION_MISSING", message: "Cửa hàng chưa cấu hình đầy đủ ngân hàng nhận chuyển khoản. Đơn chưa được tạo." } }, 503);
    }
    const customer = customerSession ? await prisma.customer.findUnique({ where: { userId: customerSession.id } }) : null;
    if (customerSession && !customer) return jsonWithCors(request, { error: { code: "CUSTOMER_PROFILE_MISSING", message: "Tài khoản chưa có hồ sơ nhận hàng." } }, 409);

    const order = await prisma.$transaction(async (tx) => {
      const rows = (await tx.product.findMany({ where: { sku: { in: [...quantities.keys()] } }, include: { category: true, brand: true } })).sort((a, b) => a.id.localeCompare(b.id));
      if (rows.length !== quantities.size) throw new Error("PRODUCT_NOT_FOUND");
      const lines = rows.map((product) => ({ product, quantity: quantities.get(product.sku)! }));
      const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
      if (!money(subtotal)) throw new Error("TOTAL_OUT_OF_RANGE");
      const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
      const total = subtotal + shippingFee;
      const orderCode = `TV-${new Date().toISOString().slice(2, 10).replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

      const created = await tx.order.create({ data: {
        orderCode, idempotencyKey, userId: customerSession?.id ?? null, customerId: customer?.id ?? null,
        recipientName, phone, email, provinceCode: typeof address.provinceCode === "string" ? address.provinceCode : null,
        provinceName, wardCode: typeof address.wardCode === "string" ? address.wardCode : null, wardName, streetAddress,
        customerNote: typeof body.note === "string" ? body.note.trim().slice(0, 1000) : null,
        subtotal, shippingFee, shippingRule: shippingFee === 0 ? "FREE_THRESHOLD" : "STANDARD_FEE", total,
        items: { create: lines.map(({ product, quantity }) => ({ productId: product.id, sku: product.sku, productName: product.name, productSlug: product.slug, imageKey: product.imageKey, productDataStatus: product.dataStatus, imageVerificationStatus: product.imageStatus, quantity, unitPrice: product.price, lineTotal: product.price * quantity })) },
        histories: { create: { toStatus: "PENDING", note: "Checkout được ghi nhận" } },
        payment: { create: { method: paymentMethod as "COD" | "BANK", amount: total, status: "PENDING" } },
      } });
      for (const line of lines) {
        const { product, quantity } = line;
        if (product.status !== "IN_STOCK" || product.stock < quantity) throw new Error("INSUFFICIENT_STOCK");
        const stockUpdate = await tx.product.updateMany({ where: { id: product.id, stock: { gte: quantity }, status: "IN_STOCK" }, data: { stock: { decrement: quantity }, soldCount: { increment: quantity } } });
        if (stockUpdate.count !== 1) throw new Error("INSUFFICIENT_STOCK");
        await tx.product.updateMany({ where: { id: product.id, stock: { lte: 0 }, status: "IN_STOCK" }, data: { status: "OUT_OF_STOCK" } });
        const lots = await tx.$queryRaw<Array<{ id: string; quantityRemaining: number; unitCost: number }>>`SELECT "id", "quantityRemaining", "unitCost" FROM "StockLot" WHERE "productId" = ${product.id} AND "quantityRemaining" > 0 AND "costConfirmedAt" IS NOT NULL AND "sourceDocumentReference" IS NOT NULL AND NOT ("sourceDocumentReference" LIKE 'SAMPLE-%') ORDER BY "receivedAt" ASC, "id" ASC FOR UPDATE`;
        let remaining = quantity;
        let totalCost = 0;
        const orderItem = await tx.orderItem.findFirstOrThrow({ where: { orderId: created.id, productId: product.id } });
        for (const lot of lots) {
          if (remaining === 0) break;
          const allocated = Math.min(remaining, lot.quantityRemaining);
          const lotUpdate = await tx.stockLot.updateMany({ where: { id: lot.id, quantityRemaining: { gte: allocated } }, data: { quantityRemaining: { decrement: allocated } } });
          if (lotUpdate.count !== 1) throw new Error("FIFO_CONFLICT");
          const cost = allocated * lot.unitCost;
          totalCost += cost;
          await tx.fifoAllocation.create({ data: { stockLotId: lot.id, orderItemId: orderItem.id, quantity: allocated, unitCost: lot.unitCost, totalCost: cost } });
          await tx.inventoryMovement.create({ data: { productId: product.id, stockLotId: lot.id, type: "SALE", quantity: -allocated, reason: `Xuất FIFO cho ${orderCode}`, reference: orderCode, idempotencyKey: `${idempotencyKey}-${product.sku}-${lot.id}` } });
          remaining -= allocated;
        }
        if (remaining > 0) throw new Error("FIFO_COST_BASIS_MISSING");
        await tx.orderItem.update({ where: { id: orderItem.id }, data: { costOfGoods: totalCost } });
      }
      return created;
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return jsonWithCors(request, { order: { id: order.id, orderCode: order.orderCode, status: "PENDING", paymentMethod, paymentStatus: "PENDING", subtotal: order.subtotal, shippingFee: order.shippingFee, total: order.total, currency: "VND", ...(paymentMethod === "BANK" ? { transfer: createTransferInstructions(order) } : {}) }, message: paymentMethod === "BANK" ? "Đơn đang chờ đối soát chuyển khoản thủ công." : "Đơn COD đã được ghi nhận; trạng thái thanh toán chờ xác nhận thu." }, 201);
  } catch (error) {
    const code = error instanceof Error ? error.message : "ORDER_UNAVAILABLE";
    const known: Record<string, [number, string]> = {
      PRODUCT_NOT_FOUND: [422, "Có sản phẩm không còn trong catalog."],
      TOTAL_OUT_OF_RANGE: [422, "Tổng tiền vượt phạm vi hỗ trợ."],
      INSUFFICIENT_STOCK: [409, "Tồn sản phẩm vừa thay đổi hoặc không đủ số lượng."],
      FIFO_COST_BASIS_MISSING: [409, "Chưa có đủ lô FIFO với giá vốn đã được cửa hàng xác nhận; đơn chưa được tạo."], FIFO_CONFLICT: [409, "Lô kho vừa được cập nhật. Đơn chưa được tạo; hãy gửi lại."],
    };
    const failure = known[code];
    if (failure) return jsonWithCors(request, { error: { code, message: failure[1] } }, failure[0]);
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const replay = await prisma.order.findUnique({ where: { idempotencyKey }, include: { payment: true } }).catch(() => null);
      if (replay && (replay.userId ?? null) === (customerSession?.id ?? null)) return jsonWithCors(request, { order: { id: replay.id, orderCode: replay.orderCode, status: replay.status, paymentMethod: replay.payment?.method, paymentStatus: replay.payment?.status, total: replay.total, ...(replay.payment?.method === "BANK" ? { transfer: createTransferInstructions(replay) } : {}) }, replayed: true });
      if (replay) return jsonWithCors(request, { error: { code: "IDEMPOTENCY_KEY_CONFLICT", message: "Mã gửi lặp đã được dùng cho một phiên đặt hàng khác." } }, 409);
    }
    return jsonWithCors(request, { error: { code: "ORDER_UNAVAILABLE", message: "Chưa thể ghi nhận đơn. Vui lòng thử lại sau." } }, 503);
  }
}

export async function GET(request: Request) {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  const session = await findSession(token, "CUSTOMER");
  if (!session) return jsonWithCors(request, { error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập để xem lịch sử đơn hàng." } }, 401);
  try {
    const orders = await prisma.order.findMany({
      where: { userId: session.id },
      select: {
        id: true,
        orderCode: true,
        status: true,
        subtotal: true,
        shippingFee: true,
        discount: true,
        total: true,
        recipientName: true,
        phone: true,
        email: true,
        provinceName: true,
        wardName: true,
        streetAddress: true,
        customerNote: true,
        carrier: true,
        trackingCode: true,
        createdAt: true,
        updatedAt: true,
        items: {
          select: {
            id: true,
            sku: true,
            productName: true,
            productSlug: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
          },
        },
        payment: {
          select: {
            id: true,
            method: true,
            status: true,
            amount: true,
          },
        },
        histories: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
            note: true,
            createdAt: true,
          },
        },
        returnRequests: {
          select: {
            id: true,
            status: true,
            reason: true,
            createdAt: true,
          },
        },
        cancelRequest: {
          select: {
            id: true,
            status: true,
            reason: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return jsonWithCors(request, {
      orders: orders.map((order) => ({
        ...order,
        transfer: order.payment?.method === "BANK" && order.payment.status === "PENDING" ? createTransferInstructions(order) : null,
      })),
    });
  } catch { return jsonWithCors(request, { error: { code: "ORDERS_UNAVAILABLE", message: "Chưa thể tải lịch sử đơn hàng." } }, 503); }
}
