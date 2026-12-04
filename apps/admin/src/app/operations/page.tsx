import Link from "next/link";
import { AdminShell } from "../../components/admin-shell";
const routes = [
  ["/orders", "Quản lý đơn hàng", "Tìm đơn, chuyển giao vận và xem payment riêng."],
  ["/payments", "Đối soát COD / QR", "Xác nhận thu thủ công kèm căn cứ và audit."],
  ["/inventory", "Tồn kho & FIFO", "Nhập lô có giá vốn thật; xuất theo lô cũ nhất."],
  ["/returns", "Đổi trả & hoàn tiền", "Duyệt, kiểm hàng, ghi nhận nhập lại và hoàn tiền."],
  ["/roles", "Nhân sự & phân quyền", "Gán permission theo hành động, được kiểm tra phía server."],
];
export default function Page() {
  return (
    <AdminShell active="/operations">
      <div className="admin-heading">
        <div>
          <small>NGHIỆP VỤ</small>
          <h1>Trung tâm vận hành</h1>
          <p>Chọn phân hệ bên dưới để quản lý đơn hàng, thanh toán, tồn kho FIFO, đổi trả và nhân sự.</p>
        </div>
      </div>
      <div className="workflow-record-list">
        {routes.map(([href, title, description]) => (
          <section className="workflow-record" key={href}>
            <header>
              <div>
                <strong>{title}</strong>
                <small>{description}</small>
              </div>
              <Link className="workflow-action" href={href}>Mở module</Link>
            </header>
          </section>
        ))}
        <section className="workflow-record">
          <header>
            <div>
              <strong>Xuất báo cáo Excel (.xlsx)</strong>
              <small>Tải trực tiếp snapshot 21 sheet từ PostgreSQL (chỉ dành cho Owner, không xuất mật khẩu/hash/token).</small>
            </div>
            <a className="workflow-action" href="/api/admin/export-xlsx" download>Tải tệp .xlsx</a>
          </header>
        </section>
      </div>
    </AdminShell>
  );
}
