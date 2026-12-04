"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StoreCollectionProduct } from "@toyverse/contracts";
import { getStoreApiBase } from "../lib/store-api";
import { Icon } from "./icon";
import { ProductCard } from "./product-card";
import { QuickViewDialog } from "./quick-view-dialog";

type Collections = {
  discounts: StoreCollectionProduct[];
  bestSellers: StoreCollectionProduct[];
};

interface CollectionStripProps {
  titleId: string;
  eyebrow: string;
  title: string;
  note?: string;
  products: StoreCollectionProduct[];
  state: "loading" | "ready" | "error";
  emptyTitle: string;
  emptyDescription: string;
  onRetry: () => void;
  showRanking?: boolean;
  seeMoreHref?: string;
}

function CollectionStripSection({
  titleId,
  eyebrow,
  title,
  note,
  products,
  state,
  emptyTitle,
  emptyDescription,
  onRetry,
  showRanking = false,
  seeMoreHref,
  onQuickView,
}: CollectionStripProps & { onQuickView: (product: StoreCollectionProduct) => void }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateScrollBounds = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollPrev(el.scrollLeft > 4);
    setCanScrollNext(maxScroll > 4 && el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || state !== "ready" || products.length === 0) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }
    const raf = window.requestAnimationFrame(updateScrollBounds);
    window.addEventListener("resize", updateScrollBounds);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScrollBounds) : null;
    observer?.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateScrollBounds);
      observer?.disconnect();
    };
  }, [products.length, state, updateScrollBounds]);

  const move = (direction: -1 | 1) => {
    const el = rowRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.8));
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * distance, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <section className="collection-strip" aria-labelledby={titleId}>
      <div className="collection-strip__intro">
        <small>{eyebrow}</small>
        <h2 id={titleId}>{title}</h2>
        {note && <p className="collection-strip__note">{note}</p>}
      </div>

      {state === "loading" ? (
        <p className="collection-strip__status" role="status">Đang tải danh sách…</p>
      ) : state === "error" ? (
        <div className="collection-strip__status" role="alert">
          <span>Chưa tải được dữ liệu.</span>
          <button type="button" className="inline-retry" onClick={onRetry}>Thử lại</button>
        </div>
      ) : products.length ? (
        <div className="collection-rail">
          <button
            type="button"
            className={`collection-rail__nav collection-rail__nav--prev${canScrollPrev ? "" : " is-hidden"}`}
            aria-label={`Cuộn ${title} sang trái`}
            aria-hidden={!canScrollPrev}
            disabled={!canScrollPrev}
            tabIndex={canScrollPrev ? 0 : -1}
            onClick={() => move(-1)}
          >
            <Icon name="arrow-left" />
          </button>

          <div
            ref={rowRef}
            className="collection-carousel"
            tabIndex={0}
            aria-label={`${title}. Có thể cuộn ngang để xem thêm`}
            onScroll={updateScrollBounds}
          >
            {products.map((product, index) => (
              <div
                className={`collection-carousel__item${showRanking && index === 0 ? " is-top-ranked" : ""}`}
                key={product.sku}
              >
                <ProductCard
                  product={showRanking ? { ...product, rank: product.rank ?? index + 1 } : product}
                  media={product.media}
                  onQuickView={onQuickView}
                />
              </div>
            ))}
            {seeMoreHref && (
              <div className="collection-carousel__item">
                <Link className="collection-see-more-card" href={seeMoreHref}>
                  <span className="collection-see-more-card__badge">{products.length} sản phẩm ưu đãi</span>
                  <strong className="collection-see-more-card__title">Xem thêm</strong>
                  <p className="collection-see-more-card__copy">
                    Khám phá toàn bộ sản phẩm đang có giá giảm tại TOYVERSE.
                  </p>
                  <span className="collection-see-more-card__cta">
                    <span>Xem tất cả</span>
                    <Icon name="arrow" />
                  </span>
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`collection-rail__nav collection-rail__nav--next${canScrollNext ? "" : " is-hidden"}`}
            aria-label={`Cuộn ${title} sang phải`}
            aria-hidden={!canScrollNext}
            disabled={!canScrollNext}
            tabIndex={canScrollNext ? 0 : -1}
            onClick={() => move(1)}
          >
            <Icon name="arrow" />
          </button>
        </div>
      ) : (
        <div className="collection-strip__empty">
          <h3>{emptyTitle}</h3>
          <p>{emptyDescription}</p>
        </div>
      )}
    </section>
  );
}

export function HomepageCollections() {
  const [data, setData] = useState<Collections | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [quickView, setQuickView] = useState<StoreCollectionProduct | null>(null);

  useEffect(() => {
    const base = getStoreApiBase();
    if (!base) { setState("error"); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    setState("loading");
    fetch(`${base}/api/store/products/collections`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json() as Promise<Collections>; })
      .then((result) => { setData(result); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); })
      .finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [retry]);

  const handleRetry = () => setRetry((value) => value + 1);
  return (
    <>
      <CollectionStripSection
        titleId="home-discounts-title"
        eyebrow="ƯU ĐÃI CỬA HÀNG"
        title="Sản phẩm đang giảm giá"
        products={data?.discounts ?? []}
        state={state}
        emptyTitle="Chưa có sản phẩm giảm giá"
        emptyDescription="Các ưu đãi mới sẽ sớm được cập nhật."
        seeMoreHref="/products?discounted=true"
        onRetry={handleRetry}
        onQuickView={setQuickView}
      />
      <CollectionStripSection
        titleId="home-best-sellers-title"
        eyebrow="ĐƯỢC YÊU THÍCH"
        title="Sản phẩm bán chạy nhất"
        products={data?.bestSellers ?? []}
        state={state}
        showRanking
        emptyTitle="Chưa có sản phẩm bán chạy"
        emptyDescription="Danh sách bán chạy sẽ xuất hiện khi có đơn hàng mới."
        onRetry={handleRetry}
        onQuickView={setQuickView}
      />
      <QuickViewDialog product={quickView} media={quickView?.media} onClose={() => setQuickView(null)} />
    </>
  );
}
