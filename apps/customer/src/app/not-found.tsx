import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found">
      <span className="eyebrow">404 · LỆCH QUỸ ĐẠO</span>
      <h1>Không tìm thấy món đồ này.</h1>
      <p>Liên kết có thể đã thay đổi hoặc sản phẩm hiện không còn kinh doanh.</p>
      <Link className="button button--primary" href="/products">Quay lại bộ sưu tập</Link>
    </main>
  );
}
