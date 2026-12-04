export interface CustomerSessionUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  phone: string | null;
  role?: string;
  address: {
    provinceCode?: string | null;
    provinceName?: string | null;
    wardCode?: string | null;
    wardName?: string | null;
    streetAddress?: string | null;
  } | null;
}

export interface CustomerSessionResult {
  status: number;
  user: CustomerSessionUser | null;
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ xử lý",
  PACKING: "Đang chuẩn bị",
  SHIPPING: "Đang giao",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  DELIVERY_FAILED: "Giao hàng chưa thành công",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ đối soát",
  PAID: "Đã xác nhận thu",
  FAILED: "Không thành công",
  REFUNDED: "Đã hoàn",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  BANK: "Chuyển khoản QR",
};

export const CANCEL_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Đang chờ cửa hàng xem xét",
  APPROVED: "Đã duyệt hủy",
  REJECTED: "Không được duyệt",
};

export const RETURN_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Đang chờ tiếp nhận",
  APPROVED: "Đã duyệt gửi hàng trả",
  RECEIVED: "Đã nhận hàng trả",
  INSPECTED: "Đã kiểm tra hàng trả",
  REFUND_PENDING: "Đang chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
  REJECTED: "Từ chối đổi trả",
};

export const RETURN_REASON_LABELS: Record<string, string> = {
  DAMAGED: "Hàng bị hư hỏng",
  WRONG_ITEM: "Nhận sai sản phẩm",
  OTHER: "Lý do khác",
};

export function getStoreApiBase(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_TOYVERSE_API_URL?.trim();
  return raw ? raw.replace(/\/$/, "") : undefined;
}

export function hasConfiguredDiscount(product: {
  price: number;
  oldPrice?: number | null;
  sale?: number | null;
}): product is { price: number; oldPrice: number; sale: number } {
  return (
    product.sale != null &&
    product.sale > 0 &&
    product.oldPrice != null &&
    product.oldPrice > product.price
  );
}

let inflightSession: Promise<CustomerSessionResult> | null = null;
let cachedSession: { at: number; result: CustomerSessionResult } | null = null;
const SESSION_COALESCE_MS = 2000;

export function clearCustomerSessionCache() {
  inflightSession = null;
  cachedSession = null;
}

/**
 * Coalesces simultaneous /api/store/auth/me calls triggered on initial layout
 * mount (StoreHeader, CartProvider, WishlistProvider) into a single request.
 */
export function fetchCustomerSession(options?: { force?: boolean }): Promise<CustomerSessionResult> {
  const apiBase = getStoreApiBase();
  if (!apiBase) return Promise.resolve({ status: 0, user: null });

  const now = Date.now();
  if (!options?.force && cachedSession && now - cachedSession.at < SESSION_COALESCE_MS) {
    return Promise.resolve(cachedSession.result);
  }
  if (!options?.force && inflightSession) {
    return inflightSession;
  }

  const request = fetch(`${apiBase}/api/store/auth/me`, { credentials: "include", cache: "no-store" })
    .then(async (response): Promise<CustomerSessionResult> => {
      if (!response.ok) return { status: response.status, user: null };
      const body = await response.json().catch(() => null);
      const user = body && typeof body === "object" && body.user ? (body.user as CustomerSessionUser) : null;
      return { status: response.status, user };
    })
    .catch((): CustomerSessionResult => ({ status: 0, user: null }))
    .then((result) => {
      cachedSession = { at: Date.now(), result };
      return result;
    })
    .finally(() => {
      if (inflightSession === request) inflightSession = null;
    });

  inflightSession = request;
  return request;
}
