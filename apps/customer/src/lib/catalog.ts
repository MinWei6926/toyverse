import rawCatalog from "../../../../src/data/data.json";
import type { CatalogData, Product, ProductMedia } from "@toyverse/contracts";

// The source catalog now carries only the current base selling price. Normalize
// removed legacy demo fields in memory so offline fallback stays contract-safe
// without writing to or rebuilding src/data/data.json.
export const catalog = {
  ...rawCatalog,
  products: rawCatalog.products.map((product) => ({
    ...product,
    oldPrice: null,
    sale: null,
    soldCount: 0,
    status: ["PREORDER", "PRE_ORDER"].includes(product.status) ? "OUT_OF_STOCK" : product.status,
  })),
} as CatalogData;

const mediaByKey = new Map(catalog.media.map((media) => [media.key, media]));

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
