export type ProductStatus = "IN_STOCK" | "OUT_OF_STOCK";
export type DataStatus = "SAMPLE_UNVERIFIED";
export type VerificationStatus = "UNVERIFIED";
export type LocalAssetStatus = "LOCAL_PREVIEW_UNVERIFIED" | "NO_LOCAL_FILES";

export interface Brand {
  name: string;
  initial: string;
  accentColor: string;
  localLogoPath: string | null;
  logoStatus: "LOCAL_FILE_UNVERIFIED" | "NO_MATCHING_LOCAL_LOGO";
}

export interface ProductMedia {
  key: string;
  alt: string;
  filename: string;
  externalURL: string | null;
  candidateImageURLs: string[];
  searchReference: string | null;
  status: string;
  imageQuery: string;
  searchUrl: string;
  verificationStatus: VerificationStatus;
  verificationNote: string;
  localAssetDirectory: string;
  localAssetFiles: string[];
  localAssetStatus: LocalAssetStatus;
}

export interface Product {
  name: string;
  slug: string;
  sku: string;
  brand: string | null;
  category: string;
  price: number;
  oldPrice: number | null;
  sale: number | null;
  stock: number;
  status: string;
  featured: boolean;
  soldCount: number;
  rating: number | null;
  imageKey: string;
  description: string;
  specs: Record<string, unknown>;
  dataStatus: DataStatus;
  dataStatusNote: string;
  imageStatus: VerificationStatus;
  imageStatusNote: string;
}

/** Store-configured promotions can appear while product identity/media retain their sample verification labels. */
export type StoreCollectionProduct = Pick<Product,
  "name" | "slug" | "sku" | "brand" | "category" | "price" | "oldPrice" | "sale" | "stock" | "status" |
  "imageKey" | "description" | "specs" | "dataStatus" | "dataStatusNote" | "imageStatus" | "imageStatusNote"
> & { media: ProductMedia; rank?: number };

export interface CatalogData {
  schemaVersion: number;
  store: string;
  currency: "VND";
  categories: string[];
  brands: Brand[];
  media: ProductMedia[];
  products: Product[];
  dataQuality: {
    catalogStatus: DataStatus;
    costBasis: "NOT_PROVIDED";
    imageVerification: VerificationStatus;
    emptyImageDirectories: string[];
    statusLabels: Record<string, string>;
  };
}

export interface StoreProductsResponse {
  products: Product[];
  media: ProductMedia[];
  categories: string[];
  brands: Brand[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  source: "postgresql";
}

export type OrderStatus = "PENDING" | "PACKING" | "SHIPPING" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "DELIVERY_FAILED";
export type PaymentMethod = "COD" | "BANK";
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";
export type AdminPermission =
  | "dashboard.read" | "orders.read" | "orders.status.shipping" | "orders.status.delivered" | "orders.cancel.review" | "orders.return.review"
  | "customers.read" | "customers.update" | "payments.read" | "payments.reconcile" | "refunds.read" | "refunds.approve" | "refunds.mark_completed"
  | "products.read" | "prices.read" | "purchasing.read" | "finance.read" | "settings.read"
  | "inventory.read" | "inventory.receive" | "inventory.adjust" | "inventory.issue" | "inventory.return_receive"
  | "support.read" | "support.respond"
  | "staff.read" | "staff.manage" | "roles.read" | "roles.manage" | "audit.read";

export interface CheckoutQuoteRequest {
  items: Array<{ sku: string; quantity: number }>;
  shippingAddress?: {
    provinceCode?: string;
    wardCode?: string;
  };
}

export interface CheckoutQuoteLine {
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  availableStock: number;
  productStatus: string;
  dataStatus: DataStatus;
  imageStatus: VerificationStatus;
}

export interface CheckoutQuoteResponse {
  currency: "VND";
  lines: CheckoutQuoteLine[];
  subtotal: number;
  discount: 0;
  shippingFee: number;
  total: number;
  shippingRule: "FREE_THRESHOLD" | "STANDARD_FEE";
  freeShippingThreshold: 999000;
  standardShippingFee: 30000;
  quoteStatus: "ESTIMATE_ONLY";
  orderPlacementEnabled: boolean;
  blockers: string[];
}

export interface CheckoutOrderRequest extends CheckoutQuoteRequest {
  paymentMethod: PaymentMethod;
  shippingAddress: {
    recipientName: string;
    phone: string;
    email?: string;
    provinceCode?: string;
    provinceName: string;
    wardCode?: string;
    wardName: string;
    streetAddress: string;
  };
  note?: string;
  idempotencyKey: string;
}

export interface CustomerSessionResponse {
  user: { id: string; name: string; email: string; phone: string | null; role: "CUSTOMER" };
}

export interface StoreOrderSummary {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  total: number;
  createdAt: string;
}
