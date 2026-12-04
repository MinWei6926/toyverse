"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Product, ProductMedia, StoreProductsResponse } from "@toyverse/contracts";
import { catalog, formatVnd, getLocalMediaUrl } from "../lib/catalog";
import { getStoreApiBase, hasConfiguredDiscount } from "../lib/store-api";
import { AddToCartButton } from "./cart-store";
import { ProductImage } from "./product-image";
import { useWishlist } from "./wishlist-store";

export function WishlistSection({ standalone = false }: { standalone?: boolean }) {
  const { skus, ready, remove } = useWishlist();
  const [products, setProducts] = useState<Product[]>(catalog.products);
  const [media, setMedia] = useState<ProductMedia[]>(catalog.media);

  const skusKey = useMemo(() => [...skus].sort().join(","), [skus]);

  useEffect(() => {
    const base = getStoreApiBase();
    if (!base || !skusKey) return;
    const controller = new AbortController();
    fetch(`${base}/api/store/products?skus=${encodeURIComponent(skusKey)}&pageSize=100`, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<StoreProductsResponse>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.media)) setMedia(data.media);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [skusKey]);

  const favoriteItems = useMemo(() => {
    const productBySku = new Map(products.map((product) => [product.sku, product]));
    const mediaByKey = new Map(media.map((item) => [item.key, item]));
    return skus
      .map((sku) => {
        const product = productBySku.get(sku);
        if (!product) return null;
        return { product, media: mediaByKey.get(product.imageKey) };
      })
      .filter((entry): entry is { product: Product; media: ProductMedia | undefined } => entry !== null);
  }, [media, products, skus]);

  return (
    <section
      id="wishlist"
      className={standalone ? "account-wishlist account-wishlist--standalone" : "account-wishlist"}
      aria-labelledby="account-wishlist-title"
    >
      <div className="account-wishlist__head">
        <div>
          <h2 id="account-wishlist-title">Danh mục yêu thích</h2>
          <p>Các sản phẩm bạn đã đánh dấu trái tim sẽ tự động đồng bộ tại đây.</p>
        </div>
        <span className="account-wishlist__count" aria-live="polite">
          {ready ? `${favoriteItems.length} sản phẩm` : "Đang tải…"}
        </span>
      </div>

      {!ready ? (
        <div className="commerce-state" role="status">Đang tải danh mục yêu thích…</div>
      ) : favoriteItems.length === 0 ? (
        <div className="account-wishlist__empty">
          <p>Bạn chưa lưu sản phẩm yêu thích nào. Nhấn biểu tượng trái tim ở góc trên bên phải mỗi thẻ sản phẩm để thêm vào danh mục này.</p>
          <Link className="button button--secondary" href="/products">Khám phá sản phẩm</Link>
        </div>
      ) : (
        <div className="account-wishlist__grid">
          {favoriteItems.map(({ product, media: itemMedia }) => {
            const image = getLocalMediaUrl(itemMedia?.localAssetFiles[0]);
            const inStock = product.status === "IN_STOCK" && product.stock > 0;
            const hasPromo = hasConfiguredDiscount(product);
            return (
              <article className="account-wishlist__item" key={product.sku}>
                <Link className="account-wishlist__thumb" href={`/products/${product.slug}`} aria-label={`Xem ${product.name}`}>
                  <ProductImage alt={itemMedia?.alt ?? product.name} compact src={image} />
                </Link>
                <div className="account-wishlist__info">
                  <div className="account-wishlist__meta">
                    <span>{product.brand ?? "Đồ sưu tầm"}</span>
                    <span>·</span>
                    <bdi>{product.sku}</bdi>
                  </div>
                  <Link className="account-wishlist__title" href={`/products/${product.slug}`}>
                    {product.name}
                  </Link>
                  <div className="account-wishlist__price">
                    <strong>{formatVnd(product.price)}</strong>
                    {hasPromo && <del>{formatVnd(product.oldPrice!)}</del>}
                  </div>
                  <span className={inStock ? "account-wishlist__stock is-in" : "account-wishlist__stock is-out"}>
                    {inStock ? "Còn hàng" : "Tạm hết hàng"}
                  </span>
                  <div className="account-wishlist__actions">
                    <AddToCartButton sku={product.sku} disabled={!inStock} />
                    <button
                      type="button"
                      className="account-wishlist__remove"
                      onClick={() => remove(product.sku)}
                      aria-label={`Bỏ yêu thích ${product.name}`}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.2 4.5c2.1 0 3.7 1.1 4.8 2.6 1.1-1.5 2.7-2.6 4.8-2.6 3.6 0 5.4 3.5 3.8 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
                      </svg>
                      <span>Bỏ thích</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
