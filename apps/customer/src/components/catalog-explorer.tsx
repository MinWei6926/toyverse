"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Product, ProductMedia, StoreProductsResponse } from "@toyverse/contracts";
import { catalog } from "../lib/catalog";
import { getStoreApiBase, hasConfiguredDiscount } from "../lib/store-api";
import { Icon } from "./icon";
import { ProductCard } from "./product-card";
import { QuickViewDialog } from "./quick-view-dialog";

interface CatalogExplorerProps {
  products: Product[];
  showAvailableOnly?: boolean;
  title?: string;
}

const PAGE_SIZE = 16;
const ALL_CATEGORIES = "Tất cả danh mục";
const ALL_BRANDS = "Tất cả thương hiệu";
const VALID_SORTS = new Set(["newest", "name_asc", "name_desc", "price_asc", "price_desc"]);

interface CatalogFilterState {
  query: string;
  category: string;
  brand: string;
  sort: string;
  minPrice: string;
  maxPrice: string;
  discountedOnly: boolean;
  currentPage: number;
}

function sanitizePriceParam(raw: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const parsed = Number(trimmed);
  return trimmed !== "" && Number.isFinite(parsed) && parsed >= 0 ? String(Math.floor(parsed)) : "";
}

function parseCatalogSearchParams(
  params: Pick<URLSearchParams, "get">,
  allowedCategories?: string[],
  allowedBrands?: string[],
): CatalogFilterState {
  const requestedCategory = params.get("category")?.trim() ?? "";
  const requestedBrand = params.get("brand")?.trim() ?? "";
  const requestedSort = params.get("sort")?.trim() ?? "";
  const requestedDiscounted = params.get("discounted");
  const requestedPage = Number(params.get("page"));

  const validCategory = requestedCategory && (!allowedCategories || allowedCategories.includes(requestedCategory))
    ? requestedCategory
    : ALL_CATEGORIES;
  const validBrand = requestedBrand && (!allowedBrands || allowedBrands.includes(requestedBrand))
    ? requestedBrand
    : ALL_BRANDS;

  return {
    query: params.get("q") ?? "",
    category: validCategory,
    brand: validBrand,
    sort: VALID_SORTS.has(requestedSort) ? requestedSort : "newest",
    minPrice: sanitizePriceParam(params.get("minPrice")),
    maxPrice: sanitizePriceParam(params.get("maxPrice")),
    discountedOnly: requestedDiscounted === "1" || requestedDiscounted === "true",
    currentPage: Number.isInteger(requestedPage) && requestedPage >= 1 ? requestedPage : 1,
  };
}

function serializeCatalogParams(state: {
  query: string;
  category: string;
  brand: string;
  discountedOnly: boolean;
  sort: string;
  minPrice: string;
  maxPrice: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set("q", state.query.trim());
  if (state.category !== ALL_CATEGORIES) params.set("category", state.category);
  if (state.brand !== ALL_BRANDS) params.set("brand", state.brand);
  if (state.discountedOnly) params.set("discounted", "true");
  if (state.sort !== "newest") params.set("sort", state.sort);
  if (state.minPrice) params.set("minPrice", state.minPrice);
  if (state.maxPrice) params.set("maxPrice", state.maxPrice);
  if (state.page > 1) params.set("page", String(state.page));
  return params.toString();
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function CatalogExplorer({ products, showAvailableOnly = false, title = "Khám phá bộ sưu tập" }: CatalogExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const resultsRef = useRef<HTMLDivElement>(null);

  const initialState = useMemo(() => parseCatalogSearchParams(searchParams), []);
  const lastReadSearchRef = useRef<string>(searchParams.toString());
  const lastPushedSearchRef = useRef<string | null>(null);

  const [query, setQuery] = useState(initialState.query);
  const [category, setCategory] = useState(initialState.category);
  const [brand, setBrand] = useState(initialState.brand);
  const [sort, setSort] = useState(initialState.sort);
  const [currentPage, setCurrentPage] = useState(initialState.currentPage);
  const [minPrice, setMinPrice] = useState(initialState.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialState.maxPrice);
  const [discountedOnly, setDiscountedOnly] = useState(initialState.discountedOnly);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [media, setMedia] = useState<ProductMedia[]>(catalog.media);
  const [remoteProducts, setRemoteProducts] = useState<Product[]>(products);
  const [categories, setCategories] = useState<string[]>(catalog.categories);
  const [brands, setBrands] = useState<string[]>(catalog.brands.map((item) => item.name));
  const [apiState, setApiState] = useState<"loading" | "ready" | "fallback">("loading");
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    const base = getStoreApiBase();
    if (!base) {
      setApiState("fallback");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    fetch(`${base}/api/store/products?page=1&pageSize=100`, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`API trả về HTTP ${response.status}`);
        return response.json() as Promise<StoreProductsResponse>;
      })
      .then(async (data) => {
        if (!Array.isArray(data.products) || !Array.isArray(data.media)) throw new Error("Không thể tải danh sách sản phẩm lúc này.");
        const pages = await Promise.all(Array.from({ length: Math.max(0, data.pagination.totalPages - 1) }, (_, index) =>
          fetch(`${base}/api/store/products?page=${index + 2}&pageSize=100`, { signal: controller.signal, headers: { Accept: "application/json" } }).then(async (response) => {
            if (!response.ok) throw new Error(`API trả về HTTP ${response.status}`);
            return response.json() as Promise<StoreProductsResponse>;
          })
        ));
        setRemoteProducts([...data.products, ...pages.flatMap((page) => page.products)]);
        setMedia([...data.media, ...pages.flatMap((page) => page.media)]);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.brands)) setBrands(data.brands.map((item) => item.name));
        setApiState("ready");
        setApiError(null);
      })
      .catch(() => {
        setApiError("Không thể cập nhật danh sách mới nhất lúc này.");
        setApiState("fallback");
      })
      .finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, []);

  const activeProducts = apiState === "ready" ? remoteProducts : products;

  // Validate URL-supplied category/brand once dynamic options are loaded
  useEffect(() => {
    if (apiState === "loading") return;
    if (category !== ALL_CATEGORIES && !categories.includes(category)) setCategory(ALL_CATEGORIES);
    if (brand !== ALL_BRANDS && !brands.includes(brand)) setBrand(ALL_BRANDS);
  }, [apiState, brand, brands, categories, category]);

  // Sync URL -> state on external navigation (nav links, header search, browser Back/Forward)
  useEffect(() => {
    const incoming = searchParams.toString();
    if (lastPushedSearchRef.current !== null && incoming === lastPushedSearchRef.current) {
      lastPushedSearchRef.current = null;
      lastReadSearchRef.current = incoming;
      return;
    }
    if (incoming === lastReadSearchRef.current) return;
    lastReadSearchRef.current = incoming;
    lastPushedSearchRef.current = null;

    const next = parseCatalogSearchParams(
      searchParams,
      apiState === "loading" ? undefined : categories,
      apiState === "loading" ? undefined : brands,
    );
    setQuery(next.query);
    setCategory(next.category);
    setBrand(next.brand);
    setSort(next.sort);
    setMinPrice(next.minPrice);
    setMaxPrice(next.maxPrice);
    setDiscountedOnly(next.discountedOnly);
    setCurrentPage(next.currentPage);
  }, [apiState, brands, categories, searchParams]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    const minVal = minPrice !== "" && Number.isFinite(Number(minPrice)) ? Number(minPrice) : null;
    const maxVal = maxPrice !== "" && Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : null;
    return activeProducts.filter((product) => {
      const matchesQuery = !needle || [product.name, product.brand ?? "", product.sku, product.category]
        .some((value) => value.toLocaleLowerCase("vi").includes(needle));
      const matchesCategory = category === ALL_CATEGORIES || product.category === category;
      const matchesBrand = brand === ALL_BRANDS || product.brand === brand;
      const matchesPrice = (minVal === null || product.price >= minVal) && (maxVal === null || product.price <= maxVal);
      const matchesDiscount = !discountedOnly || hasConfiguredDiscount(product);
      const selling = !showAvailableOnly || product.status !== "OUT_OF_STOCK";
      return matchesQuery && matchesCategory && matchesBrand && matchesPrice && matchesDiscount && selling;
    });
  }, [activeProducts, brand, category, discountedOnly, maxPrice, minPrice, query, showAvailableOnly]);

  const selectedMedia: ProductMedia | undefined = quickView ? media.find((item) => item.key === quickView.imageKey) : undefined;
  const sorted = useMemo(() => [...filtered].sort((a, b) => sort === "price_asc" ? a.price - b.price : sort === "price_desc" ? b.price - a.price : sort === "name_asc" ? a.name.localeCompare(b.name, "vi") : sort === "name_desc" ? b.name.localeCompare(a.name, "vi") : Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, "vi")), [filtered, sort]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const visibleProducts = sorted.slice(pageStart, pageStart + PAGE_SIZE);
  const pageNumbers = useMemo(() => buildPageNumbers(safePage, totalPages), [safePage, totalPages]);

  // Sync state -> URL without clobbering deep links during initial loading
  useEffect(() => {
    if (pathname !== "/products") return;
    const pageForUrl = apiState === "loading" ? currentPage : safePage;
    const nextSearch = serializeCatalogParams({
      query,
      category,
      brand,
      discountedOnly,
      sort,
      minPrice,
      maxPrice,
      page: pageForUrl,
    });
    const currentSearch = searchParams.toString();
    if (nextSearch === currentSearch) return;
    lastPushedSearchRef.current = nextSearch;
    lastReadSearchRef.current = nextSearch;
    const targetUrl = nextSearch ? `${pathname}?${nextSearch}` : pathname;
    router.replace(targetUrl, { scroll: false });
  }, [apiState, brand, category, currentPage, discountedOnly, maxPrice, minPrice, pathname, query, router, safePage, searchParams, sort]);

  function resetFilters() {
    setQuery("");
    setCategory(ALL_CATEGORIES);
    setBrand(ALL_BRANDS);
    setMinPrice("");
    setMaxPrice("");
    setDiscountedOnly(false);
    setSort("newest");
    setCurrentPage(1);
  }

  function goToPage(nextPage: number) {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    if (clamped === safePage) return;
    setCurrentPage(clamped);
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  return (
    <>
      <section className="catalog-section" id="catalog" aria-labelledby="catalog-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">TUYỂN CHỌN TỪ TOYVERSE</span>
            <h2 id="catalog-heading">{title}</h2>
          </div>
          <p>{apiState === "loading" ? "Đang tải sản phẩm…" : `${filtered.length} sản phẩm`}</p>
        </div>

        {apiError && <p className="catalog-status" role="status">{apiError}</p>}

        <div className="catalog-layout">
        <aside className="catalog-filter" aria-label="Bộ lọc sản phẩm">
          <div className="catalog-filter__head">
            <strong>BỘ LỌC</strong>
            <label className={`catalog-filter__discount-toggle${discountedOnly ? " is-active" : ""}`}>
              <input
                type="checkbox"
                checked={discountedOnly}
                onChange={(event) => { setDiscountedOnly(event.target.checked); setCurrentPage(1); }}
              />
              <span>Chỉ sản phẩm đang giảm giá</span>
            </label>
          </div>
          <label className="filter-label catalog-filter__search">
            Tìm kiếm
            <span className="search-field">
              <Icon name="search" />
              <span className="sr-only">Tìm theo tên, thương hiệu hoặc mã SKU</span>
              <input
                type="search"
                value={query}
                placeholder="Tên sản phẩm…"
                onChange={(event) => { setQuery(event.target.value); setCurrentPage(1); }}
              />
            </span>
          </label>
          <label className="filter-label">
            Thể loại
            <span className="select-field">
              <select value={category} onChange={(event) => { setCategory(event.target.value); setCurrentPage(1); }}>
                <option>{ALL_CATEGORIES}</option>
                {categories.map((name) => <option key={name}>{name}</option>)}
              </select>
            </span>
          </label>
          <label className="filter-label">
            Thương hiệu
            <span className="select-field">
              <select value={brand} onChange={(event) => { setBrand(event.target.value); setCurrentPage(1); }}>
                <option>{ALL_BRANDS}</option>
                {brands.map((name) => <option key={name}>{name}</option>)}
              </select>
            </span>
          </label>
          <div className="filter-label catalog-filter__price">
            <span>Khoảng giá (₫)</span>
            <div className="price-range">
              <input aria-label="Giá từ" type="number" min="0" placeholder="Từ" value={minPrice} onChange={(event) => { setMinPrice(event.target.value); setCurrentPage(1); }} />
              <input aria-label="Giá đến" type="number" min="0" placeholder="Đến" value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setCurrentPage(1); }} />
            </div>
          </div>
          <label className="filter-label">
            Sắp xếp
            <span className="select-field">
              <select aria-label="Sắp xếp sản phẩm" value={sort} onChange={(event) => { setSort(event.target.value); setCurrentPage(1); }}>
                <option value="newest">Nổi bật</option>
                <option value="name_asc">Tên A–Z</option>
                <option value="name_desc">Tên Z–A</option>
                <option value="price_asc">Giá thấp đến cao</option>
                <option value="price_desc">Giá cao đến thấp</option>
              </select>
            </span>
          </label>
          {(query || category !== ALL_CATEGORIES || brand !== ALL_BRANDS || minPrice || maxPrice || discountedOnly || sort !== "newest") && (
            <button
              className="clear-filters"
              type="button"
              onClick={resetFilters}
            >
              Xóa lọc
            </button>
          )}
        </aside>

        {filtered.length ? (
          <div className="catalog-results" ref={resultsRef}>
          <div className="catalog-results__top">
            <span aria-live="polite">
              Đang hiển thị {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, sorted.length)} / {sorted.length} sản phẩm
              {totalPages > 1 ? ` · Trang ${safePage}/${totalPages}` : ""}
            </span>
          </div>
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <ProductCard key={product.sku} product={product} media={media.find((item) => item.key === product.imageKey)} onQuickView={setQuickView} />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="catalog-pagination" aria-label="Phân trang sản phẩm">
              <button
                type="button"
                className="catalog-pagination__btn catalog-pagination__arrow"
                aria-label="Trang trước"
                disabled={safePage <= 1}
                onClick={() => goToPage(safePage - 1)}
              >
                <span aria-hidden="true">‹</span>
              </button>
              {pageNumbers.map((entry, idx) =>
                entry === "ellipsis" ? (
                  <span key={`ellipsis-${idx}`} className="catalog-pagination__ellipsis" aria-hidden="true">…</span>
                ) : (
                  <button
                    key={entry}
                    type="button"
                    className={`catalog-pagination__btn${entry === safePage ? " is-active" : ""}`}
                    aria-label={`Trang ${entry}`}
                    aria-current={entry === safePage ? "page" : undefined}
                    onClick={() => goToPage(entry)}
                  >
                    {entry}
                  </button>
                ),
              )}
              <button
                type="button"
                className="catalog-pagination__btn catalog-pagination__arrow"
                aria-label="Trang sau"
                disabled={safePage >= totalPages}
                onClick={() => goToPage(safePage + 1)}
              >
                <span aria-hidden="true">›</span>
              </button>
            </nav>
          )}
          </div>
        ) : (
          <div className="empty-state catalog-empty">
            <span className="empty-state__icon"><Icon name="search" /></span>
            <h3>Chưa tìm thấy món phù hợp</h3>
            <p>Thử một từ khóa khác hoặc xóa bớt bộ lọc để xem thêm sản phẩm.</p>
            <button className="button button--secondary" type="button" onClick={resetFilters}>
              Xem toàn bộ sản phẩm
            </button>
          </div>
        )}
        </div>
      </section>
      <QuickViewDialog product={quickView} media={selectedMedia} onClose={() => setQuickView(null)} />
    </>
  );
}
