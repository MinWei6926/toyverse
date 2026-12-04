import Link from "next/link";
import { notFound } from "next/navigation";
import type { StoreProductsResponse } from "@toyverse/contracts";
import { ProductGallery } from "../../../components/product-gallery";
import { AddToCartButton } from "../../../components/cart-store";
import { WishlistButton } from "../../../components/wishlist-store";
import { catalog, formatVnd, getProductBySlug, getProductMedia } from "../../../lib/catalog";
import { getStoreApiBase, hasConfiguredDiscount } from "../../../lib/store-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  return product ? { title: `${product.name} | TOYVERSE`, description: product.description } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let product = getProductBySlug(slug);
  let media = product ? getProductMedia(product) : undefined;
  let suggestions = catalog.products.filter((item) => item.category === product?.category && item.slug !== slug).slice(0, 4);
  const apiBase = getStoreApiBase();
  if (apiBase) {
    try {
      const response = await fetch(`${apiBase}/api/store/products?slug=${encodeURIComponent(slug)}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        const data = await response.json() as StoreProductsResponse;
        product = data.products.find((item) => item.slug === slug) ?? product;
        media = product ? data.media.find((item) => item.key === product?.imageKey) ?? media : media;
        if (product) {
          const relatedRes = await fetch(`${apiBase}/api/store/products?category=${encodeURIComponent(product.category)}&pageSize=8`, { cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
          if (relatedRes?.ok) {
            const relatedData = await relatedRes.json() as StoreProductsResponse;
            suggestions = relatedData.products.filter((item) => item.slug !== slug).slice(0, 4);
          }
        }
      }
    } catch {
      // Keep local catalog fallback when API is offline.
    }
  }
  if (!product) notFound();
  const images = media?.localAssetFiles ?? [];
  const hasDiscount = hasConfiguredDiscount(product);

  return (
    <main className="product-page">
      <div className="product-detail">
        <ProductGallery alt={media?.alt ?? product.name} images={images} />
        <div className="product-detail__copy">
          <div className="breadcrumbs"><Link href="/products">Sản phẩm</Link><span>/</span><span>{product.category}</span></div>
          <span className="eyebrow">{product.brand ?? "Đồ sưu tầm"} · SKU {product.sku}</span>
          <h1>{product.name}</h1>
          <div className="detail-price">
            {hasDiscount && <del>{formatVnd(product.oldPrice!)}</del>}
            <strong>{formatVnd(product.price)}</strong>
            {hasDiscount && <span>Giảm {product.sale}%</span>}
          </div>
          <p className="detail-description">{product.description}</p>
          <div className="spec-list">
            {Object.entries(product.specs).map(([label, value]) => (
              <div key={label}><span>{label}</span><strong>{String(value)}</strong></div>
            ))}
          </div>
          <div className="detail-actions">
            <AddToCartButton sku={product.sku} disabled={product.status !== "IN_STOCK" || product.stock < 1} className="button button--primary" />
            <WishlistButton sku={product.sku} productName={product.name} className="product-card__wishlist product-detail__wishlist" />
            <Link className="button button--secondary" href="/products">Tiếp tục khám phá <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </div>
      {suggestions.length > 0 && (
        <section className="related-products">
          <div><span className="eyebrow">CÙNG DANH MỤC</span><h2>Có thể bạn cũng thích</h2></div>
          <div className="related-products__links">{suggestions.map((item) => <Link href={`/products/${item.slug}`} key={item.sku}>{item.name}<span>↗</span></Link>)}</div>
        </section>
      )}
    </main>
  );
}
