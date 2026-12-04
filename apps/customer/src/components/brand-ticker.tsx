"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { catalog } from "../lib/catalog";

const allBrands = Array.from(
  new Map(catalog.brands.map((brand) => [brand.name, brand])).values(),
);

function getBrandInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function BrandSet({
  duplicate = false,
  failedLogos,
  onImageError,
}: {
  duplicate?: boolean;
  failedLogos: string[];
  onImageError: (brandName: string) => void;
}) {
  return (
    <div className="brand-ticker__set" aria-hidden={duplicate || undefined}>
      {allBrands.map((brand) => {
        const hasLogo = Boolean(brand.localLogoPath) && !failedLogos.includes(brand.name);
        return (
          <Link
            aria-label={`Xem sản phẩm ${brand.name}`}
            className="brand-ticker__item"
            href={`/products?brand=${encodeURIComponent(brand.name)}`}
            key={brand.name}
            tabIndex={duplicate ? -1 : undefined}
          >
            <span className="brand-ticker__logo" aria-hidden="true">
              {hasLogo && brand.localLogoPath ? (
                <Image
                  alt=""
                  height={34}
                  src={brand.localLogoPath.replace("/brand/", "/local-media/brand/")}
                  width={92}
                  onError={() => onImageError(brand.name)}
                />
              ) : (
                <span className="brand-ticker__fallback">{getBrandInitials(brand.name)}</span>
              )}
            </span>
            <span>{brand.name}</span>
          </Link>
        );
      })}
    </div>
  );
}

export function BrandTicker() {
  const [failedLogos, setFailedLogos] = useState<string[]>([]);

  function handleImageError(brandName: string) {
    setFailedLogos((current) => (current.includes(brandName) ? current : [...current, brandName]));
  }

  return (
    <section className="brand-strip" aria-labelledby="brand-strip-title">
      <div className="brand-strip__intro">
        <small>THƯƠNG HIỆU NỔI BẬT</small>
        <h2 id="brand-strip-title">Khám phá theo thương hiệu</h2>
      </div>
      <div
        className="brand-ticker"
        aria-label="Danh sách thương hiệu, tạm dừng chuyển động khi di chuột hoặc focus"
      >
        <div className="brand-ticker__track">
          <BrandSet failedLogos={failedLogos} onImageError={handleImageError} />
          <BrandSet duplicate failedLogos={failedLogos} onImageError={handleImageError} />
        </div>
      </div>
    </section>
  );
}
