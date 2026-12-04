"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icon";
import { ProductImage } from "./product-image";
import { getLocalMediaUrl } from "../lib/catalog";

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const imagesKey = images.join("|");
  useEffect(() => { setActiveIndex(0); }, [imagesKey]);
  const current = images[activeIndex] ?? images[0];
  return <div className="product-gallery">
    <div className="product-detail__image product-gallery__main">
      <ProductImage key={current ?? "empty"} alt={alt} src={getLocalMediaUrl(current)} />
      {images.length > 1 && <>
        <button className="product-gallery__arrow product-gallery__arrow--previous" type="button" aria-label="Xem ảnh trước" onClick={() => setActiveIndex((index) => (index - 1 + images.length) % images.length)}><Icon name="arrow-left" /></button>
        <button className="product-gallery__arrow product-gallery__arrow--next" type="button" aria-label="Xem ảnh tiếp theo" onClick={() => setActiveIndex((index) => (index + 1) % images.length)}><Icon name="arrow" /></button>
      </>}
    </div>
    {images.length > 1 && <div className="product-gallery__thumbnails" aria-label="Ảnh sản phẩm">
      {images.map((image, index) => <button key={image} className={activeIndex === index ? "is-selected" : ""} type="button" aria-label={`Xem ảnh ${index + 1}`} aria-pressed={activeIndex === index} onClick={() => setActiveIndex(index)}><ProductImage alt={`${alt}, ảnh ${index + 1}`} compact src={getLocalMediaUrl(image)} /></button>)}
    </div>}
  </div>;
}
