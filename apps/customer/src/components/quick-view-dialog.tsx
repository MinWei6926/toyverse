"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ProductMedia } from "@toyverse/contracts";
import type { ProductCardData } from "./product-card";
import { formatVnd, getLocalMediaUrl } from "../lib/catalog";
import { hasConfiguredDiscount } from "../lib/store-api";
import { Icon } from "./icon";
import { ProductImage } from "./product-image";
import { useCart } from "./cart-store";

type QuickViewProduct = ProductCardData & {
  description: string;
};

interface QuickViewDialogProps {
  product: QuickViewProduct | null;
  media?: ProductMedia;
  onClose: () => void;
}

export function QuickViewDialog({ product, media, onClose }: QuickViewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const { add } = useCart();
  const router = useRouter();
  const images = media?.localAssetFiles ?? [];
  const currentImage = images[imageIndex] ?? images[0];

  const productSku = product?.sku ?? null;

  useEffect(() => {
    setImageIndex(0);
    setQuantity(1);
    setAdded(false);
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (productSku && !dialog.open) dialog.showModal();
    if (!productSku && dialog.open) dialog.close();
    if (productSku) {
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = previousOverflow; };
    }
  }, [productSku]);

  const close = () => dialogRef.current?.close();
  const addToBag = () => {
    if (!product) return;
    add(product.sku, quantity);
    setAdded(true);
  };

  return (
    <dialog
      aria-labelledby="quick-view-title"
      className="quick-view"
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => { if (event.target === dialogRef.current) close(); }}
    >
      {product && (
        <div className="quick-view__content">
          <button className="icon-button quick-view__close" type="button" aria-label="Đóng xem nhanh" onClick={close}><Icon name="close" /></button>
          <div className="quick-view__gallery">
            <div className="quick-view__main-image">
              <ProductImage key={currentImage ?? product.sku} alt={media?.alt ?? product.name} src={getLocalMediaUrl(currentImage)} />
              {images.length > 1 && <>
                <button className="quick-view__arrow quick-view__arrow--previous" type="button" aria-label="Xem ảnh trước" onClick={() => setImageIndex((index) => (index - 1 + images.length) % images.length)}><Icon name="arrow-left" /></button>
                <button className="quick-view__arrow quick-view__arrow--next" type="button" aria-label="Xem ảnh tiếp theo" onClick={() => setImageIndex((index) => (index + 1) % images.length)}><Icon name="arrow" /></button>
              </>}
            </div>
            {images.length > 1 && (
              <div className="quick-view__thumbnails" aria-label="Chọn ảnh sản phẩm">
                {images.map((image, index) => <button className={index === imageIndex ? "is-selected" : ""} key={image} type="button" aria-label={`Ảnh ${index + 1}`} aria-pressed={index === imageIndex} onClick={() => setImageIndex(index)}><ProductImage alt={`${product.name}, ảnh ${index + 1}`} compact src={getLocalMediaUrl(image)} /></button>)}
              </div>
            )}
          </div>
          <div className="quick-view__details">
            <span className="eyebrow">{product.brand ?? "Đồ sưu tầm"} · SKU {product.sku}</span>
            <h2 id="quick-view-title">{product.name}</h2>
            <p className="quick-view__price">{formatVnd(product.price)}</p>
            {hasConfiguredDiscount(product) && <p className="quick-view__old-price"><del>{formatVnd(product.oldPrice)}</del><span>Giảm {product.sale}%</span></p>}
            <p className="quick-view__description">{product.description}</p>
            <p className="quick-view__availability">{product.status === "IN_STOCK" && product.stock > 0 ? "Còn hàng" : "Tạm hết hàng"}</p>
            <div className="quick-view__quantity">
              <span>Số lượng</span>
              <div className="quantity-control">
                <button type="button" aria-label="Giảm số lượng" disabled={quantity <= 1} onClick={() => { setQuantity((value) => Math.max(1, value - 1)); setAdded(false); }}>−</button>
                <output aria-live="polite">{quantity}</output>
                <button type="button" aria-label="Tăng số lượng" disabled={quantity >= Math.max(product.stock, 1)} onClick={() => { setQuantity((value) => Math.min(Math.max(product.stock, 1), value + 1)); setAdded(false); }}>+</button>
              </div>
            </div>
            <div className="quick-view__actions">
              <button className="button button--primary" type="button" disabled={product.status !== "IN_STOCK" || product.stock < 1} onClick={addToBag}>{added ? "Đã thêm vào giỏ hàng" : "Thêm vào giỏ hàng"}</button>
              <button className="button button--secondary" type="button" disabled={product.status !== "IN_STOCK" || product.stock < 1} onClick={() => { add(product.sku, quantity); close(); router.push("/checkout"); }}>Mua ngay</button>
            </div>
            <p className="quick-view__support">
              <Link href={`/products/${product.slug}`} onClick={close}>Xem chi tiết sản phẩm →</Link> · Cần hỗ trợ? <a href="tel:19001919">Hotline 19001919</a>
            </p>
          </div>
        </div>
      )}
    </dialog>
  );
}
