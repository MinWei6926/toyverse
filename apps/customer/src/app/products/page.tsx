import { Suspense } from "react";
import { CatalogExplorer } from "../../components/catalog-explorer";
import { catalog } from "../../lib/catalog";

export const metadata = { title: "Sản phẩm | TOYVERSE" };

export default function ProductsPage() {
  return (
    <main>
      <Suspense fallback={<section className="catalog-section"><p className="catalog-status" role="status">Đang tải danh sách sản phẩm…</p></section>}>
        <CatalogExplorer products={catalog.products} showAvailableOnly title="Tất cả sản phẩm đang bán" />
      </Suspense>
    </main>
  );
}
