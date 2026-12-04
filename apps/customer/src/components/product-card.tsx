import Link from "next/link";
import type { Product, ProductMedia } from "@toyverse/contracts";
import { formatVnd, getLocalMediaUrl } from "../lib/catalog";
import { hasConfiguredDiscount } from "../lib/store-api";
import { ProductImage } from "./product-image";
import { AddToCartButton } from "./cart-store";
import { WishlistButton } from "./wishlist-store";

export type ProductCardData = Pick<Product, "name" | "slug" | "sku" | "brand" | "category" | "price" | "stock" | "status" | "dataStatus" | "imageKey"> & Partial<Pick<Product, "featured" | "oldPrice" | "sale">> & { rank?: number };
interface ProductCardProps<T extends ProductCardData> {
  product: T;
  media?: ProductMedia;
  onQuickView?: (product: T) => void;
}

export function ProductCard<T extends ProductCardData>({ product, media, onQuickView }: ProductCardProps<T>) {
  const image = getLocalMediaUrl(media?.localAssetFiles[0]);
  const hasConfiguredPromotion = hasConfiguredDiscount(product);

  return (
    <article className="product-card">
      <div className="product-card__media">
        <Link className="product-card__image-link" href={`/products/${product.slug}`} aria-label={`Xem ${product.name}`}>
          <ProductImage alt={media?.alt ?? product.name} compact src={image} />
          {product.rank != null && (
            <span
              className={`product-card__rank${
                product.rank === 1
                  ? " product-card__rank--top"
                  : product.rank <= 3
                    ? " product-card__rank--podium"
                    : ""
              }`}
            >
              #{product.rank}
            </span>
          )}
          {product.dataStatus !== "SAMPLE_UNVERIFIED" && product.featured && <span className="featured-label">Được quan tâm</span>}
        </Link>
        <WishlistButton sku={product.sku} productName={product.name} />
      </div>
      <div className="product-card__body">
        <div className="product-card__eyebrow">
          <span>{product.brand ?? "Đồ sưu tầm"}</span>
        </div>
        <Link className="product-card__title" href={`/products/${product.slug}`}>
          {product.name}
        </Link>
        <div className="product-card__price-row">
          <strong>{formatVnd(product.price)}</strong>
          {hasConfiguredPromotion && <del>{formatVnd(product.oldPrice!)}</del>}
        </div>
        {hasConfiguredPromotion && <small className="product-promotion-note">Giảm {product.sale}%</small>}
        <div className="product-card__actions">
          {onQuickView && <button className="text-button text-button--quiet" type="button" onClick={() => onQuickView(product)} aria-label={`Xem nhanh ${product.name}`}>Xem nhanh</button>}
          <AddToCartButton sku={product.sku} disabled={product.status !== "IN_STOCK" || product.stock < 1} />
        </div>
      </div>
    </article>
  );
}
