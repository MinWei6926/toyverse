# TOYVERSE — Figma UI Reference

Tài liệu này chỉ mô tả nguồn thiết kế Figma, các frame Customer/Admin, component dùng chung, design tokens, responsive behavior trong CSS hiện tại và các lưu ý khi triển khai. Đây **không** phải README hướng dẫn cài đặt hoặc vận hành toàn bộ dự án.

## 1. Figma gốc và các frame

- **Figma file:** [TOYVERSE — UI Screens](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw)
- **Page:** `TOYVERSE — UI Screens`
- Các màn hình chính dưới đây đều là frame desktop 1440 px. Figma hiện không có bộ frame mobile/tablet riêng; responsive được mô tả theo CSS đang có trong repository.

### 1.1. Customer

| # | Tên frame trong Figma | Kích thước | Node ID | Link trực tiếp | File PNG |
|---|---|---:|---|---|---|
| 01 | `01 — Customer Homepage / Desktop 1440` | 1440 × 1750 | `13:146` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=13-146) | `01-customer-homepage.png` |
| 02 | `02 — Customer Product Listing / Desktop 1440` | 1440 × 1320 | `13:304` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=13-304) | `02-customer-product-listing.png` |
| 03 | `03 — Customer Product Detail / Desktop 1440` | 1440 × 1000 | `13:457` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=13-457) | `03-customer-product-detail.png` |
| 04 | `04 — Customer Checkout / Desktop 1440` | 1440 × 1190 | `12:2` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=12-2) | `04-customer-checkout.png` |
| 05 | `05 — Customer Account & Purchase History / Desktop 1440` | 1440 × 1040 | `12:79` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=12-79) | `05-customer-account-history.png` |

### 1.2. Admin

| # | Tên frame trong Figma | Kích thước | Node ID | Link trực tiếp | File PNG |
|---|---|---:|---|---|---|
| 06 | `06 — Admin Dashboard / Desktop 1440` | 1440 × 1120 | `12:153` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=12-153) | `06-admin-dashboard.png` |
| 07 | `07 — Admin Order Management / Desktop 1440` | 1440 × 1120 | `12:274` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=12-274) | `07-admin-order-management.png` |
| 08 | `08 — Admin Product Management / Desktop 1440` | 1440 × 1120 | `12:358` | [Mở frame](https://www.figma.com/design/OKovEcj6Ypt3CdX5Rb94nw?node-id=12-358) | `08-admin-product-management.png` |

Tên PNG trong bảng là tên tệp đích khi xuất frame từ Figma. Các tệp PNG chưa được lưu trực tiếp trong kho mã nguồn; xem hướng dẫn tại `figma-exports/EXPORT-IMAGES-HERE.md` để xuất đúng 8 frame theo kích thước gốc 1440 px.

## 2. Năm component dùng chung

| Component trong Figma | Node ID | Mục đích |
|---|---|---|
| `Component / Product Card` | `10:2` | Thẻ sản phẩm dùng lại trong các danh sách/khối trưng bày sản phẩm. |
| `Component / Customer Header` | `10:18` | Header của cửa hàng Customer. |
| `Component / Admin Sidebar` | `10:39` | Thanh điều hướng bên của khu vực Admin. |
| `Component / Admin Topbar` | `10:63` | Thanh trên cùng của khu vực Admin. |
| `Component / Admin KPI Card` | `10:69` | Thẻ số liệu KPI trên dashboard Admin. |

## 3. Màu sắc và typography

### 3.1. Bảng màu tham chiếu

| Token / vai trò | HEX | Ghi chú |
|---|---|---|
| Navy | `#202440` | Màu nhận diện chính, chữ/điều hướng Customer. |
| Navy deep | `#191D35` | Navy đậm cho vùng nhấn/nền tối. |
| Coral | `#DF716A` | Màu nhấn thương hiệu và CTA. |
| Yellow | `#F4D967` | Màu nhấn phụ, badge/điểm nổi bật. |
| Cream | `#FFFDFA` | Nền sáng chính của Customer. |
| Warm | `#F3F1EC` | Bề mặt trung tính ấm. |
| Muted | `#858797` | Văn bản phụ. |
| Line | `#EAE8E2` | Viền và đường phân cách. |
| White | `#FFFFFF` | Bề mặt/card. |
| Admin background | `#F5F6F9` | Nền tổng thể Admin hiện tại. |
| Success | `#328456` | Màu trạng thái thành công. |
| Success background | `#E8F0E6` | Nền trạng thái thành công trong palette tham chiếu. |
| Warning | `#B87527` | Màu trạng thái cảnh báo. |
| Warning background | `#FBF3D7` | Nền trạng thái cảnh báo trong palette tham chiếu. |
| Danger | `#C44D48` | Màu trạng thái lỗi/nguy hiểm. |

**Lưu ý đồng bộ màu:** CSS Customer đang dùng nhóm token Navy/Coral/Yellow/Cream/Warm như bảng trên. CSS Admin hiện định nghĩa gần tương đương nhưng có giá trị khác: Navy `#222846`, Coral `#E2706A`, Yellow `#F2D75E`, Cream `#FFFDF9`, Mist `#F2F1EE`; nền Admin là `#F5F6F9`, sidebar là `#1D223D`. Cần chủ động thống nhất token trước khi hợp nhất theme; không tự ý coi hai bộ màu là giống hệt nhau.

### 3.2. Font

- **Font chính:** `Lexend`.
- **Fallback:** `Arial, sans-serif`.
- **Các weight được import trong CSS:** 400, 500, 600, 700, 800.
- Body hiện dùng weight 600; tiêu đề, nhãn và nút có thể sử dụng 700–800 theo hierarchy của giao diện.

## 4. Responsive behavior theo CSS hiện tại

Các mô tả dưới đây được đọc từ:

- `apps/customer/src/app/globals.css`
- `apps/admin/src/app/globals.css`

| Kích thước / breakpoint | Customer | Admin |
|---|---|---|
| Desktop — trên 1100 px | Dùng bố cục desktop; container giới hạn tối đa 1290 px và căn giữa. Header, hero, listing, profile và checkout giữ dạng nhiều cột theo layout gốc. | Sidebar cố định rộng 258 px; nội dung nằm bên phải; dashboard KPI 4 cột; khu vực nội dung dùng không gian desktop. |
| Tablet — 761 đến 1100 px | Container co về `calc(100% - 48px)`; khoảng cách header/nav giảm; khu vực listing dùng 3 cột; profile giữ sidebar 220 px; checkout vẫn 2 cột với cột nội dung tối thiểu 280 px. | Sidebar thu còn 220 px; content padding giảm; KPI còn 2 cột; các grid-2 chuyển thành 1 cột. |
| Mobile — tối đa 760 px | Header/nav chuyển sang dạng mobile; menu điều hướng có thể mở/đóng; hero và product detail thành 1 cột; product grid 2 cột; bộ lọc listing có thể mở bằng nút; profile và checkout xếp dọc; footer 2 cột. | Sidebar thành drawer off-canvas (tối đa `min(290px, 84vw)`) và mở bằng menu; main không còn margin sidebar; KPI 2 cột; toolbar/search và form xếp lại; bảng dữ liệu cuộn ngang trong wrapper. |
| Mobile nhỏ — tối đa 430 px (Customer) / 390 px (Admin) | Header, nút và khoảng cách thu gọn; product grid vẫn 2 cột nhưng gap/ảnh sản phẩm nhỏ hơn; profile navigation và footer chuyển 1 cột. Một số thành phần con có media query riêng ở 420 px hoặc 600 px. | Padding và card KPI tiếp tục giảm; bảng cơ bản có min-width 620 px để cuộn ngang; bảng quản lý đơn hàng giữ min-width 1000 px. |

### Hành vi và khả năng tiếp cận chung

- `:focus-visible` được định nghĩa để hiển thị focus ring khi điều hướng bằng bàn phím.
- `prefers-reduced-motion: reduce` giảm/tắt transition, animation và smooth scrolling.
- Các vùng bảng Admin được bọc trong container cuộn ngang thay vì ép cột bảng quá hẹp.
- 8 frame Figma trong tài liệu là frame desktop 1440 px. Các mô tả mobile/tablet ở trên là behavior của CSS hiện tại, không phải frame mobile/tablet đã được thiết kế trong Figma.

## 5. Lưu ý khi triển khai

### Placeholder và dữ liệu minh họa

- Một số hình sản phẩm trong bản thiết kế là placeholder/minh họa, không phải ảnh sản phẩm thật. Khi nối catalog, dùng ảnh thực tế theo dữ liệu sản phẩm; không coi placeholder là asset sản phẩm.
- Số liệu trên dashboard, lịch sử mua hàng, đơn hàng và các trạng thái hiển thị trong Figma chỉ có mục đích minh họa bố cục. Không dùng các con số mẫu để seed hoặc ghi đè dữ liệu thật.

### Thanh toán

- Checkout thể hiện hai hướng thanh toán: COD và chuyển khoản QR.
- QR trong luồng demo không đồng nghĩa hệ thống đã tự động đối soát ngân hàng. Chỉ xác nhận thanh toán theo trạng thái/nguồn dữ liệu được Backend cung cấp; không suy ra đã thanh toán chỉ vì người dùng đã mở hoặc quét QR.

### Backend và trạng thái nghiệp vụ

- Backend/API và cơ sở dữ liệu là nguồn dữ liệu có thẩm quyền duy nhất. Customer/Admin chỉ hiển thị và gửi yêu cầu cập nhật qua API; không hard-code số liệu minh họa hoặc tự tạo trạng thái giao dịch ở frontend.
- Luồng quản lý đơn hiện giới hạn hai trạng thái hiển thị: `SHIPPING` (Đang giao) và `DELIVERED` (Đã giao). Cần giữ mapping giữa mã trạng thái Backend và nhãn UI.
- Danh mục hiện tại cần tiếp tục lấy từ nguồn dữ liệu sản phẩm hiện có; không thay thế catalog bằng sản phẩm mẫu lấy từ frame Figma.
- Bộ màn hình tham chiếu hiện không đưa voucher/coupon vào UI và không có trang theo dõi đơn riêng. Không bổ sung các luồng này chỉ dựa trên dữ liệu minh họa trong bản thiết kế; chỉ làm khi phạm vi nghiệp vụ được cập nhật.

## 6. Phạm vi frame

Trong page Figma còn có các frame thử nghiệm như `00 — TOYVERSE Canvas Test` và `01 — Color test`. Chúng không thuộc 8 màn hình Customer/Admin chính được ánh xạ trong tài liệu này.
