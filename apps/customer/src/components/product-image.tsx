"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

interface ProductImageProps {
  src?: string;
  alt: string;
  compact?: boolean;
  priority?: boolean;
}

export function ProductImage({ src, alt, compact = false, priority = false }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>();
  const failed = !src || failedSrc === src;

  useEffect(() => setFailedSrc(undefined), [src]);

  return (
    <div className={`product-image ${compact ? "product-image--compact" : ""}`}>
      {failed ? (
        <div className="image-fallback" role="img" aria-label={`${alt}: chưa có ảnh khả dụng`}>
          <span className="fallback-mark" aria-hidden="true">TV</span>
          <span>Chưa có ảnh khả dụng</span>
          <small>Hình ảnh đang được cập nhật</small>
        </div>
      ) : (
        <Image
          alt={alt}
          fill
          priority={priority}
          sizes={compact ? "(max-width: 720px) 45vw, 240px" : "(max-width: 720px) 90vw, 560px"}
          src={src}
          onError={() => setFailedSrc(src)}
        />
      )}
    </div>
  );
}
