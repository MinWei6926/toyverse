import type { Brand, CatalogData, Product, ProductMedia } from "@toyverse/contracts";

// Public UI display metadata only (category names and brand logo tickers).
// Product catalog rows, pricing, stock, and media are loaded dynamically from
// Backend API (/api/store/products) backed by PostgreSQL; private local product
// datasets (src/data/data.json) are intentionally excluded from Git.
const defaultCategories: string[] = [
  "Figure",
  "Thẻ bài",
  "Mô hình lắp ghép",
  "Xe",
  "Đồ sưu tầm khác",
];

const defaultBrands: Brand[] = [
  { name: "Bandai", initial: "B", accentColor: "#F2D75E", localLogoPath: "/brand/Bandai_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Good Smile Company", initial: "G", accentColor: "#EBAFA6", localLogoPath: "/brand/GoodSmile_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Banpresto", initial: "B", accentColor: "#A9D8E8", localLogoPath: "/brand/Banpresto_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Funko", initial: "F", accentColor: "#C5E0A0", localLogoPath: "/brand/funko_logo.jpg", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Pop Mart", initial: "P", accentColor: "#C7B8F0", localLogoPath: "/brand/PopMart_logo.webp", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Pokémon", initial: "P", accentColor: "#F2D75E", localLogoPath: "/brand/Pokemon_Logo.jpg", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Konami", initial: "K", accentColor: "#EBAFA6", localLogoPath: "/brand/Konami_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "LEGO", initial: "L", accentColor: "#A9D8E8", localLogoPath: "/brand/Lego_logo.webp", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Tamiya", initial: "T", accentColor: "#C7B8F0", localLogoPath: "/brand/Tamiya_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Academy", initial: "A", accentColor: "#C5E0A0", localLogoPath: null, logoStatus: "NO_MATCHING_LOCAL_LOGO" },
  { name: "Robotime", initial: "R", accentColor: "#A9D8E8", localLogoPath: "/brand/Robotime_logo.webp", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Hot Wheels", initial: "HW", accentColor: "#EBAFA6", localLogoPath: "/brand/HotWheels_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Burago", initial: "B", accentColor: "#F2D75E", localLogoPath: "/brand/Bburago_Logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Maisto", initial: "M", accentColor: "#C5E0A0", localLogoPath: "/brand/Maisto_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Kinsmart", initial: "K", accentColor: "#C7B8F0", localLogoPath: "/brand/KinSmart_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "WLtoys", initial: "W", accentColor: "#A9D8E8", localLogoPath: "/brand/WLtoys_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Ultra PRO", initial: "U", accentColor: "#F2D75E", localLogoPath: "/brand/Ultrapro_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
  { name: "Wizards of the Coast", initial: "W", accentColor: "#EBAFA6", localLogoPath: "/brand/Wizards_logo.png", logoStatus: "LOCAL_FILE_UNVERIFIED" },
];

export const catalog: CatalogData = {
  schemaVersion: 3,
  store: "Toyverse",
  currency: "VND",
  categories: defaultCategories,
  brands: defaultBrands,
  media: [],
  products: [],
  dataQuality: {
    catalogStatus: "SAMPLE_UNVERIFIED",
    costBasis: "NOT_PROVIDED",
    imageVerification: "UNVERIFIED",
    emptyImageDirectories: [],
    statusLabels: {
      IN_STOCK: "Còn hàng",
      OUT_OF_STOCK: "Hết hàng",
    },
  },
};

const mediaByKey = new Map<string, ProductMedia>(catalog.media.map((media) => [media.key, media]));

export function getProductMedia(product: Product): ProductMedia | undefined {
  return mediaByKey.get(product.imageKey);
}

export function getProductBySlug(slug: string): Product | undefined {
  return catalog.products.find((product) => product.slug === slug);
}

export function getLocalMediaUrl(assetPath: string | undefined): string | undefined {
  if (!assetPath) return undefined;
  const parts = assetPath.split("/").filter(Boolean);
  if (parts.length < 3 || parts[0] !== "toy_images") return undefined;
  return `/local-media/${parts.map(encodeURIComponent).join("/")}`;
}

export function formatVnd(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}
