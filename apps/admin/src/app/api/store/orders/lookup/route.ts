import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";
import { checkRateLimitAsync, getClientIp } from "../../../../../lib/rate-limit";
import { createTransferInstructions } from "../../../../../lib/transfer-payment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync("store-order-lookup", ip, 25, 5 * 60_000);
  if (!limit.allowed) {
    const res = jsonWithCors(request, { error: { code: "RATE_LIMITED", message: "Bạn tra cứu quá nhanh. Vui lòng thử lại sau ít phút." } }, 429);
    res.headers.set("Retry-After", String(limit.retryAfterSeconds));
    return res;
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonWithCors(
      request,
      { error: { code: "INVALID_JSON", message: "Nội dung gửi lên không hợp lệ." } },
      400,
    );
  }

  const orderCode = typeof body.orderCode === "string" ? body.orderCode.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  const contactFilters = [
    ...(phone ? [{ phone: { equals: phone } }] : []),
    ...(email ? [{ email: { equals: email, mode: "insensitive" as const } }] : []),
    ...(contact
      ? [
          { phone: { equals: contact } },
          { email: { equals: contact.toLowerCase(), mode: "insensitive" as const } },
        ]
      : []),
  ];

  if (!orderCode || !contactFilters.length) {
    return jsonWithCors(
      request,
      {
        error: {
          code: "MISSING_LOOKUP_FIELDS",
          message: "Vui lòng nhập mã đơn hàng và số điện thoại hoặc email đặt hàng.",
        },
      },
      422,
    );
  }

  try {
    const order = await prisma.order.findFirst({
      where: {
        orderCode: { equals: orderCode, mode: "insensitive" },
        OR: contactFilters,
      },
      select: {
        orderCode: true,
        status: true,
        createdAt: true,
        total: true,
        carrier: true,
        trackingCode: true,
        payment: {
          select: {
            method: true,
            status: true,
          },
        },
        items: {
          select: {
            id: true,
            productName: true,
            quantity: true,
            lineTotal: true,
          },
        },
        histories: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            toStatus: true,
            note: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      return jsonWithCors(
        request,
        {
          error: {
            code: "ORDER_NOT_FOUND",
            message: "Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại hoặc email đã nhập.",
          },
        },
        404,
      );
    }

    return jsonWithCors(
      request,
      {
        order: {
          ...order,
          transfer:
            order.payment?.method === "BANK" && order.payment.status === "PENDING"
              ? createTransferInstructions({ orderCode: order.orderCode, total: order.total })
              : null,
        },
      },
      200,
    );
  } catch {
    return jsonWithCors(
      request,
      {
        error: {
          code: "ORDER_LOOKUP_UNAVAILABLE",
          message: "Chưa thể tra cứu đơn hàng lúc này. Vui lòng thử lại sau.",
        },
      },
      503,
    );
  }
}
