"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FocusEvent } from "react";

interface ToyTypeItem {
  code: string;
  eyebrow: string;
  name: string;
  image: string;
  description: string;
  meta: string;
}

const toyTypes: ToyTypeItem[] = [
  {
    code: "FIG",
    eyebrow: "TRƯNG BÀY · SƯU TẦM",
    name: "Figure",
    image: "Figure.jpg",
    description:
      "Nhân vật anime, manga và siêu anh hùng từ Good Smile Company, Banpresto, Funko và Bandai để trưng bày trên kệ.",
    meta: "Nendoroid · Prize Figure · Funko Pop!",
  },
  {
    code: "TCG",
    eyebrow: "CHIẾN THUẬT · ĐẤU BÀI",
    name: "Thẻ bài",
    image: "Thẻ bài.jpg",
    description:
      "Bộ bài khởi đầu, booster pack và hộp sưu tầm cho người chơi Pokémon TCG, Yu-Gi-Oh! cùng các dòng thẻ bài phổ biến.",
    meta: "Booster Box · Structure Deck · Phụ kiện",
  },
  {
    code: "KIT",
    eyebrow: "LẮP RÁP · CHI TIẾT",
    name: "Mô hình lắp ghép",
    image: "Mô hình.webp",
    description:
      "Tự tay lắp ráp từng chi tiết từ Gundam nhiều tỷ lệ đến bộ LEGO và mô hình tĩnh trưng bày theo sở thích riêng.",
    meta: "Bandai Gundam · LEGO · Tamiya · Robotime",
  },
  {
    code: "AUTO",
    eyebrow: "DIE-CAST · ĐIỀU KHIỂN",
    name: "Xe",
    image: "Xe.jpg",
    description:
      "Xe mô hình kim loại nhiều tỷ lệ từ Hot Wheels, Burago, Maisto, Kinsmart đến xe điều khiển từ xa WLtoys.",
    meta: "Hot Wheels · Burago · Maisto · WLtoys",
  },
  {
    code: "MISC",
    eyebrow: "BLIND BOX · PHỤ KIỆN",
    name: "Đồ sưu tầm khác",
    image: "Đồ sưu tầm khác.jpg",
    description:
      "Blind box ngẫu nhiên, hộp trưng bày acrylic chống bụi và album bảo quản thẻ bài dành cho góc sưu tầm gọn gàng.",
    meta: "Pop Mart · Hộp trưng bày · Ultra PRO",
  },
];

export function ToyCategoryExplorer() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const isInteracting = hoveredIndex !== null || focusedIndex !== null;
  const activeIndex = hoveredIndex ?? focusedIndex ?? selectedIndex;

  function handleStripBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocusedIndex(null);
    }
  }

  return (
    <section className="toy-types" aria-labelledby="toy-types-title">
      <div className="toy-types__heading">
        <span className="eyebrow">KHÁM PHÁ THEO SỞ THÍCH</span>
        <h2 id="toy-types-title">Chọn thế giới bạn muốn khám phá</h2>
      </div>

      <div
        className={`toy-types__strip${isInteracting ? " is-interacting" : ""}`}
        role="list"
        onMouseLeave={() => setHoveredIndex(null)}
        onBlur={handleStripBlur}
      >
        {toyTypes.map((type, index) => {
          const isActive = index === activeIndex;
          const failed = failedImages.includes(type.name);
          const source = `/local-media/Type_of_toys/${encodeURIComponent(type.image)}`;
          const orderLabel = `0${index + 1}`;
          const categoryHref = `/products?category=${encodeURIComponent(type.name)}`;

          return (
            <article
              key={type.name}
              role="listitem"
              className={`toy-type-card${isActive ? " is-active" : ""}`}
              data-active={isActive ? "true" : "false"}
              onMouseEnter={() => setHoveredIndex(index)}
            >
              <div className="toy-type-card__media" aria-hidden="true">
                {failed ? (
                  <div className="toy-type-card__fallback">
                    <span>Không tải được ảnh</span>
                  </div>
                ) : (
                  <Image
                    src={source}
                    alt=""
                    fill
                    sizes="(max-width: 760px) 65vw, 420px"
                    onError={() =>
                      setFailedImages((current) =>
                        current.includes(type.name) ? current : [...current, type.name],
                      )
                    }
                  />
                )}
                <div className="toy-type-card__scrim" />
              </div>

              <button
                type="button"
                className="toy-type-card__trigger"
                aria-expanded={isActive}
                aria-label={isActive ? `${type.name} đang mở rộng` : `Mở rộng danh mục ${type.name}`}
                onClick={() => setSelectedIndex(index)}
                onFocus={() => setFocusedIndex(index)}
              />

              <div className="toy-type-card__top" aria-hidden="true">
                <span className="toy-type-card__index">{orderLabel}</span>
              </div>

              <div className="toy-type-card__collapsed" aria-hidden="true">
                <span className="toy-type-card__vertical-title">{type.name}</span>
                <span className="toy-type-card__code">{type.code}</span>
              </div>

              <div className="toy-type-card__expanded" aria-hidden={!isActive}>
                <span className="toy-type-card__eyebrow">{type.eyebrow}</span>
                <h3 className="toy-type-card__title">{type.name}</h3>
                <p className="toy-type-card__description">{type.description}</p>
                <p className="toy-type-card__meta">{type.meta}</p>
                <Link
                  className="toy-type-card__cta"
                  href={categoryHref}
                  tabIndex={isActive ? 0 : -1}
                  onFocus={() => setFocusedIndex(index)}
                >
                  <span>Khám phá danh mục</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
