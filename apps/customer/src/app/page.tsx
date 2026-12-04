import Link from "next/link";
import { ToyCategoryExplorer } from "../components/toy-category-explorer";
import { BrandTicker } from "../components/brand-ticker";
import { HomepageCollections } from "../components/homepage-collections";

export default function HomePage() {
  return (
    <main>
      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero__content">
          <span className="hero__eyebrow">DÀNH CHO NGƯỜI CÓ GU SƯU TẦM</span>
          <h1 id="hero-title">Mỗi món đồ.<br /><span>Một câu chuyện.</span></h1>
          <p>Figure, mô hình lắp ráp, xe die-cast và thẻ bài sưu tầm tuyển chọn dành cho người chơi.</p>
          <Link className="button button--hero" href="/products">Khám phá ngay</Link>
          <div className="hero__meta"><b>CỘNG ĐỒNG SƯU TẦM</b><span>Cùng khám phá những món đồ có câu chuyện riêng</span></div>
        </div>
        <ToyCategoryExplorer />
      </section>

      <BrandTicker />

      <HomepageCollections />

    </main>
  );
}
