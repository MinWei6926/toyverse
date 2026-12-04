import { AdminShell } from "./admin-shell";

const moduleInfo: Record<string, { title: string; eyebrow: string; description: string; status: string }> = {
  "/products": { title: "Quản lý sản phẩm", eyebrow: "CATALOG", description: "Danh mục sản phẩm hiện có trên PostgreSQL.", status: "Màn hình chỉnh sửa danh mục chưa được triển khai; xem tổng quan catalog tại trang Tổng quan." },
  "/prices": { title: "Quản lý giá bán", eyebrow: "SẢN PHẨM", description: "Lịch sử thay đổi giá bán sẽ hiển thị ở đây khi module quản lý giá được kết nối.", status: "Chưa có màn hình quản lý lịch sử giá trong phiên bản hiện tại." },
  "/suppliers": { title: "Nhà cung cấp & Nhập hàng", eyebrow: "MUA HÀNG", description: "Theo dõi nhà cung cấp, đơn mua và chứng từ nhập hàng.", status: "Module nhà cung cấp và đơn mua chưa được triển khai. Không thể tạo lô tồn kho từ màn hình này." },
  "/finance": { title: "Tài chính & Chi phí", eyebrow: "TÀI CHÍNH", description: "Tổng hợp chi phí dựa trên chứng từ và giao dịch đã ghi nhận.", status: "Chưa có dữ liệu tài chính được kết nối; hệ thống không hiển thị số liệu ước tính." },
  "/settings": { title: "Cài đặt", eyebrow: "CẤU HÌNH", description: "Cấu hình cửa hàng và vận hành.", status: "Màn hình cài đặt đang chờ triển khai; cấu hình hiện tại không thể chỉnh tại đây." },
  "/sales": { title: "Tổng quan bán hàng", eyebrow: "SALES", description: "Tổng quan dành cho nhân viên bán hàng.", status: "Chưa có dữ liệu tổng quan để hiển thị. Đơn hàng và doanh thu không được dựng minh họa." },
};

export function AdminModulePlaceholder({ path }: { path: string }) {
  const info = moduleInfo[path] ?? { title: "Tra cứu sản phẩm", eyebrow: "CATALOG", description: "Thông tin sản phẩm dành cho nhân viên bán hàng.", status: "Màn hình tra cứu chi tiết đang được hoàn thiện." };
  return <AdminShell active={path}><div className="admin-heading"><div><small>{info.eyebrow}</small><h1>{info.title}</h1><p>{info.description}</p></div></div><section className="workflow-empty" role="status"><strong>{info.status}</strong></section></AdminShell>;
}
