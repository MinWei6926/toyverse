import type { CheckoutQuoteRequest, CheckoutQuoteResponse } from "@toyverse/contracts";
import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

const FREE_SHIPPING_THRESHOLD = 999_000;
const STANDARD_SHIPPING_FEE = 30_000;
const MAX_LINES = 30;

function errorResponse(request: Request, status: number, code: string, message: string) {
  return jsonWithCors(request, { error: { code, message } }, status);
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  let payload: CheckoutQuoteRequest;
  try {
    const raw: unknown = await request.json();
    if (!raw || typeof raw !== "object" || !Array.isArray((raw as CheckoutQuoteRequest).items)) {
      return errorResponse(request, 400, "INVALID_QUOTE", "Danh sách sản phẩm không hợp lệ.");
    }
    payload = raw as CheckoutQuoteRequest;
  } catch {
    return errorResponse(request, 400, "INVALID_JSON", "Nội dung yêu cầu không phải JSON hợp lệ.");
  }

  if (payload.items.length < 1 || payload.items.length > MAX_LINES) {
    return errorResponse(request, 400, "INVALID_LINE_COUNT", `Giỏ hàng cần có từ 1 đến ${MAX_LINES} dòng sản phẩm.`);
  }

  const quantities = new Map<string, number>();
  for (const item of payload.items) {
    if (!item || typeof item.sku !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(item.sku) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      return errorResponse(request, 400, "INVALID_ITEM", "SKU hoặc số lượng sản phẩm không hợp lệ.");
    }
    quantities.set(item.sku, (quantities.get(item.sku) ?? 0) + item.quantity);
  }
  if ([...quantities.values()].some((quantity) => quantity > 99)) {
    return errorResponse(request, 400, "QUANTITY_LIMIT", "Mỗi sản phẩm chỉ được chọn tối đa 99 món.");
  }

  try {
    const rows = await prisma.product.findMany({
      where: { sku: { in: [...quantities.keys()] } },
      select: { id: true, sku: true, name: true, price: true, stock: true, status: true, dataStatus: true, imageStatus: true },
    });
    if (rows.length !== quantities.size) {
      return errorResponse(request, 422, "PRODUCT_NOT_FOUND", "Có sản phẩm không còn trong catalog. Hãy cập nhật lại giỏ hàng.");
    }

    const lines = rows.map((product) => {
      const quantity = quantities.get(product.sku)!;
      return {
        sku: product.sku,
        name: product.name,
        quantity,
        unitPrice: product.price,
        lineTotal: product.price * quantity,
        availableStock: product.stock,
        productStatus: product.status,
        dataStatus: product.dataStatus,
        imageStatus: product.imageStatus,
      };
    });
    const blockers: string[] = [];
    const unavailable = lines.find((line) => {
      if (line.productStatus !== "IN_STOCK" || line.availableStock < line.quantity) return true;
      return false;
    });
    if (unavailable) {
      return jsonWithCors(request, {
        error: {
          code: "INSUFFICIENT_STOCK",
          message: `Tồn kho hiện có của ${unavailable.sku} chưa đủ cho số lượng đã chọn.`,
        },
      }, 409);
    }

    const groupedLots = await prisma.stockLot.groupBy({
      by: ["productId"],
      where: {
        productId: { in: rows.map((row) => row.id) },
        quantityRemaining: { gt: 0 },
        costConfirmedAt: { not: null },
        sourceDocumentReference: { not: null },
        NOT: { sourceDocumentReference: { startsWith: "SAMPLE-" } },
      },
      _sum: { quantityRemaining: true },
    });
    const fifoByProductId = new Map(groupedLots.map((entry) => [entry.productId, entry._sum.quantityRemaining ?? 0]));
    for (const line of lines) {
      const product = rows.find((row) => row.sku === line.sku)!;
      if ((fifoByProductId.get(product.id) ?? 0) < line.quantity) {
        blockers.push("FIFO_COST_BASIS_MISSING");
        break;
      }
    }

    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    if (!Number.isSafeInteger(subtotal)) return errorResponse(request, 422, "TOTAL_OUT_OF_RANGE", "Tổng tiền vượt phạm vi hỗ trợ.");
    const freeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
    const response: CheckoutQuoteResponse = {
      currency: "VND",
      lines,
      subtotal,
      discount: 0,
      shippingFee: freeShipping ? 0 : STANDARD_SHIPPING_FEE,
      total: subtotal + (freeShipping ? 0 : STANDARD_SHIPPING_FEE),
      shippingRule: freeShipping ? "FREE_THRESHOLD" : "STANDARD_FEE",
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      standardShippingFee: STANDARD_SHIPPING_FEE,
      quoteStatus: "ESTIMATE_ONLY",
      orderPlacementEnabled: blockers.length === 0,
      blockers: [...new Set(blockers)],
    };
    return jsonWithCors(request, response);
  } catch {
    return errorResponse(request, 503, "QUOTE_UNAVAILABLE", "Chưa thể tính tạm tính. Hãy thử lại sau.");
  }
}
