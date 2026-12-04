"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Product, ProductMedia, StoreProductsResponse } from "@toyverse/contracts";
import { catalog, formatVnd, getLocalMediaUrl } from "../lib/catalog";
import { useCheckoutQuote } from "../lib/checkout-quote";
import { getStoreApiBase } from "../lib/store-api";
import { useCart } from "./cart-store";
import { ProductImage } from "./product-image";

export function CartPage() {
  const { items, ready, setQuantity, remove } = useCart();
  const [products, setProducts] = useState<Product[]>(catalog.products);
  const [media, setMedia] = useState<ProductMedia[]>(catalog.media);
  const [catalogSource, setCatalogSource] = useState<"loading" | "database" | "sample">("loading");
  const quote = useCheckoutQuote(ready ? items : []);

  const skuKey = useMemo(() => items.map((item) => item.sku).sort().join(","), [items]);

  useEffect(() => {
    const apiBase = getStoreApiBase();
    if (!apiBase) { setCatalogSource("sample"); return; }
    const controller = new AbortController();
    const url = skuKey ? `${apiBase}/api/store/products?skus=${encodeURIComponent(skuKey)}` : `${apiBase}/api/store/products?page=1&pageSize=100`;
    fetch(url, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("catalog unavailable"); return response.json() as Promise<StoreProductsResponse>; })
      .then((data) => {
        if (!Array.isArray(data.products) || !Array.isArray(data.media)) throw new Error("catalog contract mismatch");
        setProducts(data.products); setMedia(data.media); setCatalogSource("database");
      })
      .catch(() => { if (!controller.signal.aborted) setCatalogSource("sample"); });
    return () => controller.abort();
  }, [skuKey]);

  const productBySku = useMemo(() => new Map(products.map((product) => [product.sku, product])), [products]);
  const mediaByKey = useMemo(() => new Map(media.map((item) => [item.key, item])), [media]);
  const lineCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return <div className="commerce-page">
    <div className="commerce-shell"><nav className="commerce-breadcrumb" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Túi hàng</span></nav>
      <div className="commerce-heading"><div><span className="eyebrow">ĐƠN HÀNG CỦA BẠN</span><h1>Túi hàng</h1><p>{ready ? `${lineCount} sản phẩm` : "Đang đọc túi hàng"}</p></div><Link className="button button--secondary" href="/products">Tiếp tục chọn sản phẩm</Link></div>
      {catalogSource === "sample" && <p className="commerce-notice" role="status">Không thể cập nhật giá mới nhất lúc này. Vui lòng thử lại sau.</p>}
      {!ready ? <div className="commerce-state" role="status">Đang tải túi hàng…</div> : items.length === 0 ? <div className="commerce-empty"><h2>Túi hàng đang trống</h2><p>Sản phẩm bạn thêm sẽ xuất hiện ở đây.</p><Link className="button button--primary" href="/products">Xem sản phẩm</Link></div> : <div className="cart-layout">
        <section className="cart-lines" aria-label="Sản phẩm trong túi">
          {items.map((item) => {
            const product = productBySku.get(item.sku);
            return <article className="cart-line" key={item.sku}>
              <ProductImage alt={product?.name ?? item.sku} compact src={getLocalMediaUrl(mediaByKey.get(product?.imageKey ?? "")?.localAssetFiles[0])} />
              <div className="cart-line__details"><span className="cart-line__sku">SKU <bdi>{item.sku}</bdi></span><h2>{product?.name ?? "Sản phẩm không còn kinh doanh"}</h2><p>{[product?.brand, product?.category].filter(Boolean).join(" · ")}</p>{product?.oldPrice != null && product.oldPrice > product.price && <del>{formatVnd(product.oldPrice)}</del>}<strong>{product ? formatVnd(product.price) : "Cần cập nhật"}</strong>{product?.sale != null && product.sale > 0 && <small>Giảm {product.sale}%</small>}</div>
              <div className="quantity-control" aria-label={`Số lượng ${product?.name ?? item.sku}`}><button type="button" aria-label={`Giảm số lượng ${item.sku}`} disabled={item.quantity <= 1} onClick={() => setQuantity(item.sku, item.quantity - 1)}>−</button><output aria-live="polite">{item.quantity}</output><button type="button" aria-label={`Tăng số lượng ${item.sku}`} disabled={item.quantity >= 99} onClick={() => setQuantity(item.sku, item.quantity + 1)}>+</button></div>
              <button className="cart-remove" type="button" onClick={() => remove(item.sku)} aria-label={`Xóa ${product?.name ?? item.sku} khỏi túi`}>Xóa</button>
            </article>;
          })}
        </section>
        <aside className="quote-panel" aria-label="Tóm tắt giỏ hàng"><h2>Tóm tắt giỏ hàng</h2>{quote.loading ? <p role="status">Đang tính tạm tính…</p> : quote.error ? <p className="field-error" role="alert">{quote.error}</p> : quote.quote ? <>
          <dl><div><dt>Tạm tính</dt><dd>{formatVnd(quote.quote.subtotal)}</dd></div><div><dt>Phí giao hàng</dt><dd>{quote.quote.shippingFee === 0 ? "Miễn phí" : formatVnd(quote.quote.shippingFee)}</dd></div><div className="quote-total"><dt>Tổng tạm tính</dt><dd>{formatVnd(quote.quote.total)}</dd></div></dl>
          <p className="quote-help">Phí giao hàng chuẩn 30.000₫ · Miễn phí từ 999.000₫.</p>
          <Link className="button button--primary cart-checkout-link" href="/checkout">Tiếp tục thanh toán</Link>
        </> : <p>Đang tải tạm tính…</p>}</aside>
      </div>}
    </div>
  </div>;
}
