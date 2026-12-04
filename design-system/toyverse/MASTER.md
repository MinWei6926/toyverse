# TOYVERSE — Hệ thống Thiết kế (Design System)

Tài liệu quy chuẩn bảng màu, kiểu chữ, khoảng cách và điểm ngắt responsive áp dụng cho Customer Storefront (`apps/customer`) và Admin Portal (`apps/admin`).

## 1. Bảng màu

### Customer Storefront (`apps/customer/src/app/globals.css`)

| Vai trò | Mã màu | Ghi chú sử dụng |
| --- | --- | --- |
| Nền chính (Cream) | `#FFFDFA` | Nền trang tổng thể |
| Bề mặt phụ (Warm) | `#F3F1EC` | Khối nội dung, nền thẻ phụ |
| Bề mặt nổi (White) | `#FFFFFF` | Thẻ sản phẩm, hộp thoại, biểu mẫu |
| Chữ chính & điều hướng (Navy) | `#202440` | Tiêu đề, văn bản chính (độ tương phản > 11:1 trên `#FFFDFA`) |
| Navy đậm | `#191D35` | Nền khối nhấn tối |
| Nhấn chính / CTA (Coral) | `#DF716A` | Nút hành động chính, badge giá ưu đãi (`#C9605A` khi hover) |
| Nhấn phụ (Yellow) | `#F4D967` | Nhãn nổi bật, điểm nhấn phụ |
| Văn bản phụ (Muted) | `#626472` | Mô tả phụ, metadata |
| Đường viền (Line) | `#EAE8E2` | Viền thẻ và đường phân cách |
| Trạng thái thành công | `#2E7D52` | Xác nhận hợp lệ, tồn kho khả dụng |
| Trạng thái cảnh báo | `#B87527` | Chờ đối soát, lưu ý vận hành |
| Trạng thái lỗi | `#B83B3B` | Cảnh báo lỗi biểu mẫu, trạng thái hủy |

### Admin Portal (`apps/admin/src/app/globals.css`)

| Vai trò | Mã màu | Ghi chú sử dụng |
| --- | --- | --- |
| Nền tổng thể | `#F5F6F9` | Nền vùng làm việc chính |
| Thanh điều hướng trái | `#1D223D` | Sidebar cố định trên desktop, drawer dọc trên mobile |
| Chữ chính | `#222846` | Tiêu đề, số liệu bảng |
| Nhấn chính | `#E2706A` | Nút hành động, mục đang chọn |
| Nhấn phụ | `#F2D75E` | Điểm nhấn trạng thái trên nền tối |

## 2. Kiểu chữ

- **Font chính:** `Lexend`, fallback `Segoe UI, Arial, sans-serif`.
- **Trọng lượng:** `400` (nội dung), `500`–`600` (nhãn và nút), `700`–`800` (tiêu đề và KPI).

## 3. Khoảng cách & ổn định bố cục

- Thang khoảng cách chuẩn: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`.
- Bo góc nhất quán: `6px`–`8px` (nút, ô nhập liệu), `12px`–`16px` (thẻ sản phẩm, modal).
- Áp dụng `scrollbar-gutter: stable` để tránh xô lệch ngang khi chuyển giữa trang ngắn và trang dài.
- Giữ ổn định trạng thái phiên trên Admin bằng `AdminSessionProvider` tại root layout để tránh nháy menu.

## 4. Điểm ngắt Responsive & Khả năng tiếp cận

| Điểm ngắt | Customer (`:3000`) | Admin (`:3001`) |
| --- | --- | --- |
| `> 1100px` | Container tối đa `1290px`, lưới `4` cột, checkout `2` cột | Sidebar `258px`, KPI `4` cột |
| `761px – 1100px` | Lưới `3` cột, hồ sơ sidebar `220px` | Sidebar `220px`, KPI `2` cột |
| `<= 760px` | Lưới `2` cột, bộ lọc mở theo nút, xếp dọc checkout/hồ sơ | Sidebar thành drawer dọc (`flex-direction: column`), bảng cuộn ngang trong khung riêng |
| `<= 420px` (`390px`) | Nút giỏ `.header-action` co giãn không tràn badge, nút *Tra cứu* dạng icon, tổng hàng 1 header `< 350px` | Padding và thẻ KPI thu gọn, bảng dữ liệu cuộn ngang không tràn trang |

- Hiển thị vòng focus rõ ràng qua `:focus-visible`.
- Tôn trọng `prefers-reduced-motion: reduce` khi cuộn mượt hoặc chuyển động giao diện.
- Toàn bộ trường bắt buộc trên biểu mẫu hiển thị dấu `*`.
