# TOYVERSE — PROJECT SPECIFICATION

> [!WARNING]
> **Tài liệu baseline lịch sử (Historical Baseline):** Nội dung bên dưới phản ánh đặc tả ban đầu từ archive nguồn và đã được thay thế bởi hiện trạng kiến trúc/nghiệp vụ trong [README.md](../README.md) và [apps/admin/prisma/DATA-OPERATIONS.md](../apps/admin/prisma/DATA-OPERATIONS.md) (PostgreSQL cổng `5433`, phí ship `30.000₫` / miễn phí từ `999.000₫`, không Pre-order, không đổi trả 30 ngày, mật khẩu tối thiểu 8 ký tự).

> **Tên dự án:** TOYVERSE — Nền tảng thương mại điện tử dành cho cộng đồng sưu tầm  
> **Tài liệu:** Đặc tả tổng thể dự án, nghiệp vụ, giao diện, Backend API, database và kế hoạch nghiệm thu  
> **Phiên bản:** 2.0 — Hợp nhất source ZIP và business specification  
> **Ngày cập nhật:** 02/12/2026  
> **Source baseline:** `TOYVERSE-ADDRESS-SEARCH-SELECT-UPDATE (1).zip`  
> **Repository root sau giải nén:** `TOYVERSE-fullstack/TOYVERSE-fullstack/`  
> **Ngôn ngữ giao diện hiện hành:** Tiếng Việt  
> **Đơn vị tiền tệ:** VND

---

## 0. Mục đích, phạm vi và quy tắc sử dụng tài liệu

Tài liệu này là đặc tả thống nhất cho dự án TOYVERSE. Nội dung được tổng hợp từ:

1. Source archive được cung cấp, bao gồm Customer, Admin, API Route Handlers, Prisma schema, seed, catalog JSON và script kiểm tra.
2. Tài liệu hiện hành trong source: `README.md`, `CHECK-REPORT.md`, `docs-project/CURRENT-UI-SCOPE.md`, `docs-project/UPDATE-ACCOUNT-CART-PREORDER.md`, `docs-project/CHANGELOG-HERO-COPY-AND-PREORDER-SHOWCASE.md`, `docs-project/ADDRESS-DATA-SOURCE.md`, `docs-project/RESPONSIVE-QA-CHECKLIST.md` và các tài liệu liên quan.
3. `spec.md` phiên bản trước và các quyết định nghiệp vụ đã được người dùng chấp thuận trong cuộc trao đổi.

### 0.1. Quy ước trạng thái

Mỗi yêu cầu hoặc mô tả trong tài liệu được hiểu theo một trong các nhãn sau:

- **[SOURCE — ĐÃ CÓ TRONG CODE]**: quan sát trực tiếp được trong source archive. Điều này không đồng nghĩa đã được kiểm thử runtime hoặc production.
- **[SOURCE — ĐƯỢC GHI TRONG DOC]**: được tài liệu trong archive mô tả là phạm vi hoặc hành vi hiện tại; cần phân biệt với xác minh trực tiếp bằng code.
- **[TARGET — YÊU CẦU CẦN ĐẠT]**: yêu cầu nghiệp vụ/kỹ thuật đã thống nhất, là đích triển khai của dự án.
- **[GAP — CÒN THIẾU]**: source hiện tại chưa đáp ứng đầy đủ yêu cầu đích.
- **[OPEN — CẦN DỮ LIỆU/CẤU HÌNH]**: cần thông tin chính thức từ cửa hàng, không được tự suy đoán.
- **[OUT OF SCOPE]**: không thuộc phạm vi phiên bản hiện hành.

### 0.2. Thứ tự ưu tiên khi tài liệu trong ZIP mâu thuẫn

Source archive chứa một số tài liệu lịch sử mô tả các giai đoạn trước, trong đó từng có yêu cầu song ngữ, chuyển đổi USD và voucher/coupon. Để xác định phạm vi hiện hành, áp dụng thứ tự:

1. Quyết định nghiệp vụ đã được người dùng xác nhận và tài liệu spec này.
2. `README.md` tại root dự án.
3. `docs-project/CURRENT-UI-SCOPE.md` và `docs-project/UPDATE-ACCOUNT-CART-PREORDER.md`.
4. `CHECK-REPORT.md` và changelog gần nhất.
5. Tài liệu kế hoạch/summary cũ chỉ dùng để tham khảo lịch sử; không được tự khôi phục chức năng đã bị loại bỏ.
6. Code hiện có được dùng để xác định trạng thái triển khai thực tế; nếu code khác với yêu cầu đích, ghi nhận là GAP thay vì âm thầm xem code là chính sách nghiệp vụ.

### 0.3. Mục tiêu của tài liệu

- Giúp đội phát triển hiểu đầy đủ TOYVERSE đang có gì và cần hoàn thiện gì.
- Tránh thay đổi kiến trúc hoặc dữ liệu sản phẩm đã thống nhất.
- Mô tả đầy đủ hành vi Customer, Admin, API, database và quy tắc vận hành.
- Làm cơ sở cho việc thiết kế migration, triển khai nghiệp vụ, kiểm thử và nghiệm thu.
- Cung cấp ma trận `PASS / FAIL / NOT TESTED` có bằng chứng; không tuyên bố một chức năng hoàn thành chỉ vì đã có trang UI hoặc model database.

---

# PHẦN I — TỔNG QUAN SẢN PHẨM VÀ KIẾN TRÚC

## 1. Tổng quan TOYVERSE

TOYVERSE là nền tảng thương mại điện tử tập trung vào nhóm sản phẩm sưu tầm, bao gồm:

- Figure và mô hình nhân vật.
- Thẻ bài TCG.
- Mô hình lắp ghép.
- Xe mô hình.
- Các sản phẩm sưu tầm khác.

Hệ thống gồm hai ứng dụng web độc lập và một lớp dữ liệu dùng chung:

| Thành phần | Vai trò | Địa chỉ local | Production dự kiến |
|---|---|---|---|
| Customer Storefront | Khách duyệt sản phẩm, thêm giỏ, thanh toán, quản lý tài khoản và lịch sử mua hàng | `http://localhost:3000` | `https://toyverse.vn` |
| Admin Portal | Quản lý cửa hàng, đơn hàng, khách, kho, nhà cung cấp, Pre-order, tài chính, hỗ trợ, đánh giá, nhân viên | `http://localhost:3001` | `https://admin.toyverse.vn` |
| Backend API | Cung cấp API cho Customer và Admin; hiện nằm trong ứng dụng Admin | `http://localhost:3001/api` | `https://admin.toyverse.vn/api` |
| PostgreSQL | Nguồn dữ liệu vận hành chính | Docker PostgreSQL `localhost:5432` | PostgreSQL production riêng |

**Nguyên tắc kiến trúc [CHỐT]:** Customer và Admin là hai website riêng, nhưng không có hai database riêng. Cả hai sử dụng cùng Backend API và PostgreSQL. Admin là nơi quản lý dữ liệu vận hành; Customer đọc/ghi dữ liệu nghiệp vụ thông qua API.

## 2. Mục tiêu kinh doanh và người dùng

### 2.1. Nhóm người dùng

| Nhóm | Mục đích sử dụng | Phạm vi dữ liệu |
|---|---|---|
| Khách chưa đăng nhập | Duyệt catalog, tìm kiếm, xem chi tiết, thêm giỏ và checkout hàng thông thường | Dữ liệu sản phẩm công khai; đơn guest nếu luồng được cho phép |
| Khách hàng có tài khoản | Đăng ký/đăng nhập, cập nhật hồ sơ, đặt Pre-order, xem lịch sử mua hàng | Chỉ dữ liệu tài khoản và đơn hàng liên quan |
| Chủ cửa hàng | Điều hành toàn bộ hoạt động và cấu hình | Toàn hệ thống |
| Quản trị viên | Quản lý vận hành theo quyền được cấp | Theo permission được cấp |
| Nhân viên bán hàng | Xử lý đơn hàng và thông tin khách | Theo nhiệm vụ và permission |
| Nhân viên kho | Nhập kho, xuất kho, lô FIFO và PO | Dữ liệu hàng hóa/kho được cấp |
| Nhân viên hỗ trợ | Tiếp nhận yêu cầu hỗ trợ và đánh giá | Ticket/review theo quyền |

### 2.2. Mục tiêu chức năng

1. Duy trì catalog chính xác, có SKU duy nhất.
2. Khách dễ dàng khám phá và mua sản phẩm.
3. Checkout phải được tính lại hoàn toàn ở Backend.
4. Lưu đơn hàng và lịch sử mua hàng gắn với tài khoản khi khách đăng nhập.
5. Quản trị đơn hàng, trạng thái giao hàng và thanh toán.
6. Quản lý nhà cung cấp, phiếu mua hàng, nhập kho và tồn theo lô.
7. Tính giá vốn theo FIFO và hỗ trợ báo cáo lợi nhuận.
8. Quản lý chiến dịch Pre-order và reservation.
9. Có nền tảng hỗ trợ khách hàng, đánh giá, vai trò và audit.
10. Đưa hệ thống lên production sau khi hoàn tất các điều kiện bảo mật, dữ liệu và kiểm thử.

## 3. Kiến trúc kỹ thuật hiện hành

### 3.1. Sơ đồ tổng thể

```text
┌─────────────────────────────┐
│       Customer Web          │
│  Next.js 15 / React 19      │
│  localhost:3000             │
└──────────────┬──────────────┘
               │ HTTPS / fetch / cookie session
               │ /api/store/*
               ▼
┌──────────────────────────────────────────┐
│           Admin + Backend App            │
│  Next.js 15 / React 19                    │
│  localhost:3001                           │
│                                          │
│  Admin UI: /admin/*                       │
│  Admin API: /api/admin/*                  │
│  Customer API: /api/store/*               │
│  Auth API: /api/auth/*                    │
│                                          │
│  Prisma 6 / Validation / Business Logic   │
└───────────────────┬──────────────────────┘
                    │ Prisma Client
                    ▼
┌──────────────────────────────────────────┐
│              PostgreSQL 16               │
│ users, products, orders, inventory,       │
│ FIFO, suppliers, preorder, finance,       │
│ support, reviews, roles, audit            │
└──────────────────────────────────────────┘
```

### 3.2. Công nghệ thực tế trong package

| Hạng mục | Phiên bản/Thư viện trong package | Vai trò |
|---|---|---|
| Runtime | Node.js 20 LTS trở lên | Môi trường chạy |
| Package manager | npm | Cài dependencies và chạy scripts |
| Framework | Next.js 15.5.6 | App Router, UI và Route Handlers |
| UI library | React 19.1.1 | Component UI |
| Language | TypeScript 5.8.3 | Kiểu dữ liệu |
| CSS | Tailwind CSS 3.4.17 + CSS | Responsive styling |
| Icon | Lucide React 0.468.0 | Icon giao diện |
| Animation | Framer Motion 12.23.12 (Customer) | Hiệu ứng UI |
| Database | PostgreSQL 16 Alpine trong Docker local | Lưu dữ liệu |
| ORM | Prisma 6.19.0 | Schema, client, truy vấn và seed |
| Validation | Zod 4.1.12 | Validate payload |
| Password hashing | bcryptjs 3.0.2 | Hash mật khẩu |
| Session JWT | jose 6.1.0 | Ký/xác minh session JWT |

### 3.3. Cấu trúc thư mục quan trọng

```text
TOYVERSE-fullstack/
├── package.json
├── docker-compose.yml
├── README.md
├── CHECK-REPORT.md
├── UPGRADE-6-PHASES.md
├── DEPLOYMENT-SUBDOMAINS.md
├── SEARCHABLE-ADDRESS-SELECT-UPDATE.md
├── CUSTOMER-LOCALE-UPDATE.md
├── docs-project/
│   ├── CURRENT-UI-SCOPE.md
│   ├── UPDATE-ACCOUNT-CART-PREORDER.md
│   ├── TOYVERSE-PROJECT-SUMMARY.md
│   ├── TOYVERSE-UPGRADE-PLAN.md
│   ├── UPGRADE-IMPLEMENTATION-STATUS.md
│   ├── ADDRESS-DATA-SOURCE.md
│   ├── RESPONSIVE-QA-CHECKLIST.md
│   └── changelog/UI notes
├── docs/
│   └── README-original-requirements.md
├── scripts/
│   ├── setup-windows.ps1
│   └── verify-source.mjs
└── apps/
    ├── customer/
    │   ├── data/products.json
    │   ├── public/brand/
    │   └── src/
    │       ├── app/
    │       ├── components/
    │       └── lib/
    └── admin/
        ├── prisma/
        │   ├── schema.prisma
        │   ├── seed.ts
        │   └── products.json
        └── src/
            ├── app/admin/
            ├── app/api/
            ├── components/
            ├── lib/
            └── middleware.ts
```

Archive có một lớp thư mục lồng tên `TOYVERSE-fullstack/TOYVERSE-fullstack/`. Khi giải nén cần đi vào thư mục bên trong có `package.json`, `apps/`, `docker-compose.yml` và `README.md` để chạy lệnh.

### 3.4. Scripts chính

**Root `package.json`:**

| Script | Lệnh/ý nghĩa |
|---|---|
| `db:up` | `docker compose up -d` |
| `dev:customer` | Chạy Customer |
| `dev:admin` | Chạy Admin/API |
| `build:customer` | Build Customer |
| `build:admin` | Build Admin |
| `typecheck:customer` | Typecheck Customer |
| `typecheck:admin` | Typecheck Admin |
| `verify:source` | Chạy `scripts/verify-source.mjs` |
| `setup:windows` | Chạy setup PowerShell |
| `validate:admin` | Prisma validate |
| `generate:admin` | Prisma generate |

**Admin `package.json`:** `dev`, `build`, `start`, `db:generate`, `db:migrate`, `db:seed`, `typecheck`, `db:format`, `db:validate`. Package tự gọi `prisma generate` sau `npm install` và trước `dev`/`build`.

**Customer `package.json`:** `dev`, `build`, `start`, `typecheck`.

---

# PHẦN II — DỮ LIỆU SẢN PHẨM VÀ TRẢI NGHIỆM CUSTOMER

## 4. Catalog sản phẩm và nguyên tắc bảo toàn dữ liệu

### 4.1. Nguồn dữ liệu catalog

Hai file catalog phải được giữ đồng bộ:

- Customer: `apps/customer/data/products.json`.
- Admin seed: `apps/admin/prisma/products.json`.

**[SOURCE] Kết quả kiểm tra trong archive:**

- 56 sản phẩm ở Customer catalog.
- 56 sản phẩm ở Admin seed catalog.
- Tập SKU được báo cáo là khớp.
- SHA-256 của hai file theo `CHECK-REPORT.md`: `48ce3a9a3d616f7bfc92c54da281e2747f7f4f8b44b32bac35e71950f5b39394`.
- 5 nhóm danh mục: `Figure`, `Thẻ bài`, `Mô hình lắp ghép`, `Xe`, `Đồ sưu tầm khác`.
- 18 thương hiệu trong catalog.
- Theo thống kê trực tiếp trên JSON: 53 sản phẩm `IN_STOCK`, 3 sản phẩm `PRE_ORDER` tại thời điểm archive.

### 4.2. Các trường catalog

| Trường | Ý nghĩa |
|---|---|
| `name` | Tên sản phẩm |
| `slug` | Slug dùng cho URL chi tiết |
| `sku` | Mã SKU duy nhất, khóa nghiệp vụ |
| `brand` | Tên thương hiệu |
| `category` | Tên danh mục |
| `price` | Giá hiện tại VND |
| `oldPrice` | Giá cũ nếu có |
| `sale` | Tỷ lệ/giá trị khuyến mại được biểu diễn trong catalog; cần xác định cách hiển thị theo dữ liệu thực tế |
| `stock` | Tồn ban đầu trong catalog |
| `status` | `IN_STOCK`, `PRE_ORDER`, `OUT_OF_STOCK` |
| `featured` | Có nằm trong nhóm nổi bật hay không |
| `soldCount` | Số lượng đã bán dùng xếp hạng Hot Trend |
| `rating` | Điểm rating nếu có dữ liệu |
| `imageKey` | Khóa media/ảnh minh họa |
| `description` | Mô tả |
| `specs` | JSON thông số kỹ thuật |

### 4.3. Quy tắc nhập catalog và seed

- SKU là unique; seed upsert theo SKU.
- `seed.ts` hiện dùng `update: {}` khi upsert Product/Category/Brand/User Admin: bản ghi đã tồn tại sẽ không bị ghi đè bởi seed. Đây là hành vi bảo toàn dữ liệu hiện có.
- Không tự ý xóa, thay thế hoặc viết lại 56 sản phẩm trong hai file.
- Không tự tạo URL ảnh hoặc ảnh được trình bày như ảnh sản phẩm chính hãng.
- Nếu catalog thiếu ảnh thật, UI được phép dùng placeholder trung tính theo danh mục.
- PostgreSQL là nguồn dữ liệu vận hành sau khi import/seed; JSON đóng vai trò catalog nguồn/seed/đối chiếu, không được dùng làm nguồn quyết định giá/tồn sau khi dữ liệu đã vận hành trong DB.
- Giá vốn không có trong catalog nguồn. Không lấy giá bán làm giá vốn và không tự suy đoán unit cost.

### 4.4. Quy tắc Product status

| Status | Ý nghĩa | Hành vi Customer |
|---|---|---|
| `IN_STOCK` | Sản phẩm có thể bán theo tồn kho sẵn | Có thể thêm vào túi nếu còn đủ tồn |
| `PRE_ORDER` | Sản phẩm đang có quy trình/chiến dịch đặt trước | Chỉ thêm vào túi khi campaign phù hợp và đang cho phép đặt |
| `OUT_OF_STOCK` | Không thể mua ngay | CTA bị khóa/hiển thị hết hàng |

Tạo Pre-order campaign trong Admin hiện thay trạng thái Product sang `PRE_ORDER` nhưng giữ nguyên số stock. Việc chuyển lại trạng thái sau khi campaign kết thúc cần được xử lý rõ trong nghiệp vụ vận hành, không tự suy ra rằng hàng đã được nhập chỉ vì campaign chuyển `ARRIVED`.

## 5. Nhận diện thương hiệu và chuẩn UI/UX

### 5.1. Định hướng thương hiệu

TOYVERSE sử dụng hình ảnh một cửa hàng dành cho cộng đồng sưu tầm: thân thiện, có cá tính, tập trung vào sản phẩm và bộ sưu tập.

- Logo: `apps/customer/public/brand/toyverse-emblem.png`.
- Font: Lexend; source ghi nhận trọng lượng mặc định SemiBold (600), tiêu đề/CTA có thể dùng trọng lượng đậm hơn.
- Icon: Lucide React.
- Hiệu ứng: ưu tiên chuyển động có mục đích; giảm chuyển động theo `prefers-reduced-motion`.
- Focus: có trạng thái `:focus-visible`.

### 5.2. Màu sắc đang được khai báo trong CSS Customer

| Token | Giá trị hiện tại |
|---|---|
| `--navy` | `#202440` |
| `--navy-deep` | `#191d35` |
| `--coral` | `#df716a` |
| `--yellow` | `#f4d967` |
| `--cream` | `#fffdfa` |
| `--warm` | `#f3f1ec` |
| `--muted` | `#858797` |
| `--line` | `#eae8e2` |

Một số tài liệu thiết kế cũ ghi các giá trị gần tương tự nhưng không hoàn toàn trùng. Khi chỉnh CSS, ưu tiên token đang tồn tại trong code và tránh tạo theme song song nếu không có thay đổi thương hiệu được duyệt.

### 5.3. Responsive và accessibility

- Các bố cục Customer/Admin cần responsive trên mobile, tablet và desktop.
- Admin mobile có sidebar dạng drawer, nút mở/đóng và scrim.
- Bảng dữ liệu có vùng cuộn riêng khi cần, không gây tràn ngang toàn trang.
- Các nút/icon-only cần accessible name.
- Form phải có label, trạng thái lỗi và disabled có thể nhận biết.
- Quick View hỗ trợ đóng bằng Escape/backdrop, trả focus và containment Tab theo CHECK-REPORT.
- Hỗ trợ `prefers-reduced-motion`.
- Kích thước QA: 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1920×1080.
- **Trạng thái:** source có responsive hardening và checklist, nhưng browser QA trực tiếp chưa được xác nhận trong môi trường đóng gói.

## 6. Customer Storefront — trang và hành vi

### 6.1. Header và navigation

**Route/component:** `apps/customer/src/components/site-header.tsx`.

Hành vi hiện hành:
- Logo TOYVERSE dạng logo-only, điều hướng về `/`.
- Thanh tìm kiếm căn giữa, gửi query tới `/products?q=...`.
- Túi hàng hiển thị số lượng item.
- Khi chưa đăng nhập: hiển thị đăng nhập/đăng ký.
- Khi đăng nhập: hiển thị lời chào theo tên, liên kết thông tin tài khoản và nút đăng xuất.
- Menu chính: Trang chủ, Sản phẩm, Hỗ trợ; thêm Thông tin tài khoản khi đã đăng nhập.
- Header có menu mobile.
- Session label được đồng bộ từ API `/api/store/auth/me`; `localStorage` chỉ lưu cache hiển thị, không phải nguồn xác thực.
- Đăng xuất gọi Backend, xóa session cache và giỏ hàng.

**GAP cần lưu ý:** thanh topbar hiện có nội dung quảng bá miễn phí giao hàng từ 499K và đổi trả trong 30 ngày; nội dung này không đồng nhất với baseline phí giao hàng 999K và chính sách return chưa có thời hạn được xác nhận. Cần sửa theo chính sách thực tế trước production.

### 6.2. Trang chủ `/`

**File:** `apps/customer/src/app/page.tsx`.

Các khu vực chính:
1. Hero có thông điệp:
   - Eyebrow: “DÀNH CHO NGƯỜI CÓ GU SƯU TẦM”.
   - Tiêu đề: “Mỗi món đồ. Một câu chuyện.”
   - Mô tả: “Từ chiếc figure đầu tiên đến bộ sưu tập bạn tự hào trưng bày — hãy để TOYVERSE đồng hành cùng niềm vui khám phá của bạn.”
2. Hero category panels, giới thiệu các nhóm sản phẩm.
3. Trust strip và khu vực thương hiệu.
4. Khu thương hiệu có danh sách thương hiệu và điều hướng sang `/products?brand=<brand-name>`.
5. Showcase 3 tab:
   - **Deal sốc mỗi ngày:** sản phẩm `IN_STOCK`, ưu tiên discount cao.
   - **Sản phẩm Hot Trend:** sản phẩm `IN_STOCK`, sắp xếp theo `soldCount` giảm dần.
   - **Sắp mở bán / Pre-order:** sản phẩm `PRE_ORDER`, sắp xếp theo ngày dự kiến về hàng.
6. Lọc danh mục và thương hiệu trong showcase.
7. Danh sách sản phẩm dạng horizontal track, có điều khiển cuộn và trạng thái trống.
8. CTA sang trang listing theo tab: deal, sort sold hoặc Pre-order.
9. Các khu nội dung cộng đồng/đăng ký nhận thông tin theo UI hiện tại.

Quick View tại card và showcase:
- Mở dialog qua React Portal vào `document.body` để tránh bị clipping từ card/track transform.
- Có nút đóng, đóng bằng Escape và click backdrop.
- Có thêm vào túi và link xem chi tiết.
- Có xử lý focus/scroll theo ghi chú trong CHECK-REPORT.

Yêu cầu dữ liệu: khi gọi `/api/store/preorders`, campaign phải thuộc trạng thái và thời gian có thể hiển thị; không cho người dùng đặt trước qua campaign chưa mở/đã đóng/hết suất.

### 6.3. Danh sách sản phẩm `/products`

**Files:** `apps/customer/src/app/products/page.tsx`, `components/product-listing.tsx`.

Chức năng:
- Tìm kiếm theo tên sản phẩm/thương hiệu ở UI; API catalog hiện tìm theo tên hoặc SKU.
- Lọc danh mục.
- Lọc thương hiệu.
- Lọc tình trạng: tất cả, còn hàng, Pre-order, hết hàng.
- Lọc mức giá:
  - Dưới 500.000 VND.
  - 500.000–2.000.000 VND.
  - Trên 2.000.000 VND.
- Sắp xếp: nổi bật, giá thấp, giá cao, mới, bán chạy.
- Query string đồng bộ trạng thái filter, gồm `q`, `category`, `brand`, `status`, `deal`, `sort`.
- Nếu truy cập với `?brand=...`, bộ lọc thương hiệu phải tự chọn đúng.
- Có thể bỏ lọc thương hiệu hoặc xóa toàn bộ bộ lọc.
- Filter mobile có vùng cuộn riêng, sticky heading và nút đóng.
- Product card có CTA chính “Thêm vào túi ngay” và Quick View.

**Nguồn dữ liệu thực tế:** `useCustomerProducts()` khởi tạo từ fallback JSON, sau đó fetch `/api/store/products` và thay bằng dữ liệu DB khi API phản hồi. Đây là fallback hiển thị; Backend vẫn phải là nguồn xác thực cho checkout.

### 6.4. Chi tiết sản phẩm `/products/[slug]`

**File:** `apps/customer/src/app/products/[slug]/page.tsx`.

Hành vi:
- Hiển thị breadcrumb, thương hiệu, tên, giá, thông tin sản phẩm và thông số.
- Tab nội dung: Thông số, Mô tả, Đánh giá.
- Hiển thị tình trạng hàng.
- Chọn số lượng.
- Thêm vào túi hàng; với Pre-order gửi `isPreOrder` và campaign ID.
- CTA đặt trước khi sản phẩm có campaign hợp lệ.
- Nút yêu thích.
- Không cho mua sản phẩm hết hàng hoặc Pre-order chưa có campaign hợp lệ.

**GAP:** nút yêu thích hiện lưu dữ liệu ở trình duyệt; không có API wishlist để đồng bộ đa thiết bị. Khu đánh giá hiện có thông điệp placeholder, không phải đánh giá verified purchase hoàn chỉnh.

### 6.5. Giỏ hàng `/cart`

**File:** `apps/customer/src/app/cart/page.tsx`.

- Giỏ hàng hiện được lưu tại `localStorage` key `toyverse-cart`.
- Mỗi dòng gồm `id` (đang dùng SKU), `name`, `price`, `qty`, `isPreOrder`, `preOrderCampaignId`.
- Có tăng/giảm số lượng; giới hạn UI từ 1 đến 99.
- Có xóa dòng sản phẩm.
- Hiển thị nhãn PRE-ORDER cho dòng đặt trước.
- Có tóm tắt tổng tiền và CTA checkout.
- Giỏ được reset sau login/register/logout/đặt hàng thành công theo changelog hiện hành.

**Nguyên tắc [TARGET]:** giỏ client không phải nguồn sự thật. Backend phải tải lại Product theo SKU, lấy giá và trạng thái từ DB, xác thực campaign/stock và tự tính tiền khi checkout.

**GAP:** cart chưa có backend persistence, vì vậy chưa đồng bộ đa thiết bị. Không được mô tả cart hiện tại là giỏ hàng đồng bộ tài khoản.

### 6.6. Checkout `/checkout`

**File:** `apps/customer/src/app/checkout/page.tsx`.

Thông tin nhận hàng:
- Họ tên người nhận.
- Điện thoại.
- Email nhận thông báo (không bắt buộc trong UI).
- Tỉnh/thành.
- Phường/xã/đặc khu.
- Số nhà/tên đường.
- Ghi chú cho cửa hàng.

Phương thức thanh toán hiện có:
- COD.
- Chuyển khoản ngân hàng bằng QR.

Hành vi:
- Lấy giỏ từ `localStorage`.
- Kiểm tra session Customer qua `/api/store/auth/me`.
- Nếu giỏ có Pre-order, yêu cầu đăng nhập.
- Tạo mã đơn phía client hiện tại rồi gửi tới `POST /api/store/orders`.
- Backend kiểm tra SKU, giá, trạng thái, stock và campaign.
- Khi thành công, hiển thị mã đơn và tổng tiền, xóa túi hàng, cung cấp link về lịch sử mua hàng.
- Không có trường coupon/voucher.

**[GAP]:**
- Mã đơn phải chuyển sang tạo ở Backend để giảm nguy cơ trùng/giả mạo và gắn với idempotency.
- Bank info hiện được hard-code trong trang Checkout. Phải chuyển sang cấu hình an toàn, xác nhận chủ tài khoản và không commit thông tin nhận tiền thật vào source công khai.
- Không được coi nút “Đã chuyển” là bằng chứng thanh toán. QR hiện chỉ đưa đơn vào trạng thái chờ đối soát thủ công.
- UI ship hiện đang tính theo tên tỉnh có chuỗi “Hồ Chí Minh” hoặc subtotal >= 999.000. Đây chưa đáp ứng yêu cầu vùng nội thành cấu hình theo xã/phường.
- UI và Backend cùng tính shipping ở client/server hiện tại; mục tiêu là chỉ hiển thị ước tính ở client, Backend quyết định và trả về phí chính thức.

### 6.7. Đăng ký `/register`

Yêu cầu form hiện hành:
- Họ tên.
- Email.
- Tỉnh/thành.
- Xã/phường.
- Số nhà/tên đường.
- Username.
- Password.
- Confirm password tại UI.

Backend route hiện validate:
- Name tối thiểu 2 ký tự, tối đa 100.
- Email đúng định dạng, chuẩn hóa lowercase.
- Username 3–32 ký tự, chỉ gồm chữ/số/dấu chấm/gạch ngang/gạch dưới, chuẩn hóa lowercase.
- Password 8–100 ký tự.
- Province code/name, ward code/name, street address bắt buộc.
- Duplicate email/username trả HTTP 409.
- Hash bcrypt 12 rounds.
- Tạo User và Customer liên quan trong transaction.
- Tạo Customer session sau đăng ký.

### 6.8. Đăng nhập `/login`, đăng xuất và session Customer

- Đăng nhập bằng username hoặc email cùng password.
- Backend kiểm tra role `CUSTOMER`, trạng thái active và bcrypt hash.
- Session cookie `toyverse_customer_session`, JWT ký bằng `AUTH_SECRET`, thời hạn 30 ngày.
- Cookie có HttpOnly, SameSite=Lax, Secure khi production.
- Logout xóa cookie ở Backend.
- Header fetch `/api/store/auth/me` để xác thực phiên.
- Đăng nhập/đăng ký thành công điều hướng về trang chủ theo tài liệu UI hiện hành.

### 6.9. Quên mật khẩu `/forgot-password`

- Source hiện có trang UI.
- **[GAP]** Chưa có API gửi email/SMS, token dùng một lần, thời hạn token, quy trình đặt mật khẩu mới hoặc nhà cung cấp mail/SMS.
- Không công bố chức năng quên mật khẩu là sẵn sàng production cho đến khi hoàn thiện luồng server-side và kiểm thử.

### 6.10. Hồ sơ `/account/profile`

- Tải User và thông tin Customer từ `/api/store/auth/me`.
- Có cập nhật tên, số điện thoại và địa chỉ theo API PATCH.
- Hiển thị ba đơn gần nhất; có thể mở toàn bộ trong khung cuộn.
- Hiển thị liên kết lịch sử mua hàng.
- Có mục sản phẩm yêu thích.
- Favorites hiện lưu ở localStorage `toyverse-favorites` và sự kiện custom `toyverse-favorites`.
- Nút đăng xuất xóa giỏ và session phía trình duyệt, sau đó gọi Backend.

**GAP:** wishlist chưa đồng bộ với User/DB; thông tin đơn hàng có backend nhưng các chức năng hủy/xác nhận nhận hàng/review chưa được nối thành flow hoàn chỉnh.

### 6.11. Lịch sử mua hàng `/account/history`

- Gọi `GET /api/store/orders` với cookie Customer.
- API chỉ lấy `Order` có `userId` là User trong session.
- Hiển thị mã đơn, ngày đặt, sản phẩm, số lượng, trạng thái, payment method/status và tổng tiền.
- Không có timeline realtime hoặc route tracking độc lập.
- Khi không đăng nhập, redirect về `/login`.

**[CHỐT]** Đây là nơi duy nhất cho khách xem tiến trình đơn hàng trong phiên bản hiện hành; không tạo trang theo dõi riêng.

### 6.12. Trang hỗ trợ `/services`

- Form UI có tên, email/điện thoại, mã đơn, loại vấn đề và nội dung.
- Source hiện tại khi submit chỉ đổi sang trạng thái “Đã ghi nhận thông tin” ở phía trình duyệt.
- Thông báo UI ghi rõ biểu mẫu hiện chưa kết nối hệ thống gửi yêu cầu.
- Thông tin liên hệ hiển thị trên trang là dữ liệu cấu hình/placeholder giao diện cần xác nhận trước production.

**[GAP]** Cần Customer API tạo SupportTicket và kết nối message thread với Admin; không được xem UI hiện tại là đã gửi ticket lên PostgreSQL.

### 6.13. Các trang nội dung Footer

Có tám route nội dung động tại `/pages/[slug]`:

1. `/pages/huong-dan-mua-hang`
2. `/pages/phuong-thuc-thanh-toan`
3. `/pages/van-chuyen-giao-nhan`
4. `/pages/cau-hoi-thuong-gap`
5. `/pages/chinh-sach-bao-hanh`
6. `/pages/doi-tra-hoan-tien`
7. `/pages/bao-mat-thong-tin`
8. `/pages/dieu-khoan-su-dung`

Nội dung hiện được khai báo trong `pageContent` ở `apps/customer/src/app/pages/[slug]/page.tsx`, dùng layout chung, breadcrumb, icon, sections/FAQ và CTA tới Phiếu hỗ trợ.

**Lưu ý:** đây là nội dung thông tin khởi đầu. Thời hạn bảo hành, đổi trả, thời gian xử lý hoàn tiền, phí vận chuyển hai chiều và điều khoản phải được cửa hàng xác nhận trước khi công bố như chính sách pháp lý chính thức.

---

# PHẦN III — ADMIN PORTAL VÀ NGHIỆP VỤ VẬN HÀNH

## 7. Admin Portal — điều hướng và trang chức năng

Admin dùng `AdminFrame` với sidebar và topbar; responsive sidebar drawer trên mobile. Các route hiện có:

| Route | Trang | Chức năng hiện tại |
|---|---|---|
| `/admin` | Tổng quan | Thống kê đơn, sản phẩm, khách hàng, doanh thu 30 ngày, cảnh báo tồn và đơn gần đây |
| `/admin/products` | Sản phẩm | Tìm kiếm, thêm, sửa, xóa sản phẩm |
| `/admin/orders` | Đơn hàng | Tìm kiếm/lọc, xem thông tin và cập nhật trạng thái giao vận |
| `/admin/customers` | Khách hàng | Tìm kiếm theo tên/email/điện thoại, số đơn, tổng chi tiêu |
| `/admin/inventory` | Kho hàng | Nhập tồn đầu kỳ, nhập kho bổ sung, lô FIFO, movements và tồn thấp |
| `/admin/suppliers` | Nhà cung cấp | Danh sách/tạo nhà cung cấp |
| `/admin/preorders` | Pre-order | Chiến dịch, reservation và dữ liệu khách đặt trước |
| `/admin/finance` | Tài chính & lợi nhuận | Doanh thu thuần, COGS, lợi nhuận, chi phí |
| `/admin/analytics` | Phân tích | Doanh thu và số đơn theo ngày trong 30 ngày |
| `/admin/support` | Hỗ trợ | Danh sách ticket và thao tác hỗ trợ hiện có |
| `/admin/reviews` | Đánh giá | Danh sách và quản lý trạng thái/reply |
| `/admin/staff` | Vai trò & phân quyền | Tạo role, permission keys và gán người dùng |
| `/admin/settings` | Cài đặt | Thông tin cửa hàng và hiển thị phí ship/ngưỡng (hiện read-only) |

Không có trang khuyến mãi/voucher trong menu Admin hiện hành.

## 8. Dashboard và báo cáo

### 8.1. Dashboard `/admin`

API `GET /api/admin/dashboard` trả về:
- Tổng số đơn đã tạo.
- Tổng số sản phẩm.
- Tổng số Customer.
- Tổng tiền đơn trong 30 ngày gần nhất theo logic hiện có.
- Số đơn đang `PENDING`.
- Số sản phẩm tồn <= 5.
- Tám đơn mới nhất.
- Năm sản phẩm có `soldCount` cao.

**GAP:** chỉ số hiện tại là truy vấn tổng hợp cơ bản, chưa đồng nghĩa doanh thu tiền đã thu. Cần thống nhất dashboard metrics với trạng thái payment và điều kiện loại trừ đơn hủy/giao thất bại/hoàn tiền.

### 8.2. Analytics `/admin/analytics`

API `GET /api/admin/analytics` tạo chuỗi 30 ngày, trả `date`, `revenue`, `orders`. Source hiện loại trừ `CANCELLED` và `DELIVERY_FAILED` khi truy vấn các đơn.

### 8.3. Finance `/admin/finance`

API `GET /api/admin/finance` hiện tính:
- `revenue = Σ(subtotal - discount)` trên các đơn có status khác `CANCELLED`.
- `cogs = Σ(OrderItem.costOfGoods)`.
- `grossProfit = revenue - cogs`.
- `expenses = Σ(Expense.amount)`.
- `netAfterExpenses = grossProfit - expenses`.
- Đếm OrderItem có `costOfGoods = 0` để cảnh báo giá vốn chưa đầy đủ.

**[GAP]** Cách tính hiện chưa loại đầy đủ đơn `DELIVERY_FAILED`, chưa phản ánh Payment/Refund records riêng, và `costOfGoods = 0` cũng có thể là giá vốn thực tế bằng 0 chứ không nhất thiết thiếu dữ liệu. Cần bổ sung cờ `costingStatus`/nguồn giá vốn rõ ràng và định nghĩa lại revenue theo chính sách kế toán vận hành.

## 9. Quản lý sản phẩm Admin

**API:** `GET|POST /api/admin/products`, `PATCH|DELETE /api/admin/products/:id`.

Hiện có:
- Tìm theo tên/SKU.
- Lọc status.
- Tạo sản phẩm theo SKU, slug, name, description, price, stock, status, brand/category, featured, imageKey, specs.
- Category/Brand được upsert theo name khi tạo/sửa.
- Sửa sản phẩm.
- Xóa sản phẩm; DELETE hiện giới hạn user role `ADMIN`.

**Yêu cầu đích:**
- Không cho xóa cứng sản phẩm đã có order item, stock lot, movement hoặc lịch sử tài chính; ưu tiên archive/inactive.
- Giá/tồn sửa đổi phải có validation và audit.
- Điều chỉnh stock phải qua Inventory module thay vì sửa stock tuỳ tiện từ form Product.
- Bảo toàn SKU và snapshot dữ liệu OrderItem cũ.
- Product `PRE_ORDER` không được bán qua luồng hàng sẵn thông thường.

## 10. Quản lý đơn hàng Admin

**API:**
- `GET /api/admin/orders`: tìm kiếm theo mã đơn, người nhận, điện thoại; lọc trạng thái.
- `PATCH /api/admin/orders/:id`: cập nhật status, carrier, trackingCode, internal note.

UI hiện chỉ cho phép chọn:
- `SHIPPING` — Đang giao.
- `DELIVERED` — Đã giao.

Validator Zod ở `src/lib/validators.ts` cũng chỉ chấp nhận hai trạng thái đó, không chỉ ẩn ở UI.

Các thông tin hiển thị: mã đơn, khách hàng, địa chỉ giao, tổng tiền, sản phẩm, cờ Pre-order, payment method/status, trạng thái hiện tại.

**GAP:** API hiện cho phép session Admin/Staff chung mà chưa check permission theo action; chưa kiểm tra đầy đủ graph chuyển trạng thái, quyền nhảy trạng thái, payment prerequisites hoặc chống cập nhật đồng thời. Khi nâng cấp phải thêm validate trạng thái hiện tại, transition graph, actor/audit và transaction.

## 11. Quản lý khách hàng

**API:** `GET /api/admin/customers?q=...`.

Trả danh sách Customer tìm theo tên/email/phone, kèm số lượng đơn. UI hiển thị email, điện thoại, số đơn, tổng chi tiêu, ngày tạo.

**Yêu cầu đích:** quyền xem PII phải giới hạn theo vai trò; tránh trả toàn bộ Customer fields không cần thiết; hỗ trợ phân trang khi dữ liệu lớn.

## 12. Nhà cung cấp và Purchase Order

### 12.1. Supplier

Model `Supplier` lưu:
- Tên và mã nhà cung cấp.
- Người liên hệ.
- Email, điện thoại, địa chỉ.
- Ghi chú.
- `isActive`.
- Quan hệ PurchaseOrder và StockLot.

API tạo Supplier nằm trong `POST /api/admin/operations` với `resource='supplier'`. PATCH supplier trong `/api/admin/operations/supplier/:id` hiện chỉ đổi `isActive`.

### 12.2. Purchase Order

Model `PurchaseOrder` và `PurchaseOrderItem` lưu:
- Mã PO unique.
- Supplier.
- Status: `DRAFT`, `SENT`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`.
- Ngày đặt, ngày dự kiến, ngày nhận.
- Dòng sản phẩm, quantity ordered, quantity received, unit cost.

API:
- `POST /api/admin/purchase-orders`: tạo PO.
- `POST /api/admin/purchase-orders/:id/receive`: nhận một phần hoặc toàn bộ PO.

Khi nhận hàng, source hiện:
1. Lấy PO và items.
2. Tính quantity được nhận (không vượt phần còn lại).
3. Cập nhật `quantityReceived`.
4. Cộng `Product.stock`.
5. Tạo `StockLot` với supplier, PO item, lotCode, quantity và unitCost.
6. Tạo InventoryMovement dương.
7. Cập nhật trạng thái PO `PARTIALLY_RECEIVED`/`RECEIVED`.
8. Ghi AuditLog.

**GAP:** cần kiểm tra PO status trước khi nhận; validate dữ liệu item và quyền; bảo đảm idempotency và đồng thời; hỗ trợ sửa/cancel PO có kiểm soát; tránh nhận hàng hai lần.

## 13. Quản lý kho và FIFO

### 13.1. Model và nguồn dữ liệu

- `Product.stock`: tồn kho tổng hiện hành.
- `StockLot`: từng lô nhập và giá vốn.
- `FifoAllocation`: dòng phân bổ lô vào OrderItem.
- `InventoryMovement`: sổ biến động tồn.

### 13.2. Nhập tồn đầu kỳ

API: `POST /api/admin/inventory/opening-lots`.

Source hiện kiểm tra:
- Sản phẩm tồn tại.
- Số lượng lô đầu kỳ phải khớp chính xác `Product.stock`.
- Sản phẩm chưa có StockLot.
- `unitCost` là số nguyên không âm.
- `lotCode` tối thiểu 3 ký tự và unique.
- Tạo lô và ghi audit.

Không được dùng giá bán làm giá vốn. Tồn đầu kỳ không có lịch sử nhập phải được cửa hàng cung cấp số lượng/giá nhập thực tế.

### 13.3. Nhập kho bổ sung/điều chỉnh

API: `POST /api/admin/inventory`.

Source hiện nhận `productId`, `quantityChange`, `reason`; với quantity dương yêu cầu `unitCost` và tạo StockLot. Sau đó tạo InventoryMovement. Với quantity âm, code hiện cập nhật stock nhưng chưa thực hiện FIFO allocation tương ứng.

**[GAP]** Luồng xuất/điều chỉnh âm cần được chuẩn hóa: mọi xuất kho thực tế phải đi qua FIFO hoặc loại giao dịch điều chỉnh có reason/actor/đối ứng phù hợp; không được âm kho.

### 13.4. FIFO — quy tắc đích

- FIFO (First In, First Out) phân bổ từ StockLot có `receivedAt` sớm nhất.
- `quantityRemaining > 0` mới được phân bổ.
- Một OrderItem có thể được phân bổ từ nhiều StockLot.
- Mỗi FifoAllocation lưu stockLotId, orderItemId, quantity, unitCost và totalCost.
- `OrderItem.costOfGoods` là snapshot tổng giá vốn của dòng hàng.
- `totalCost = quantity × unitCost`.
- `costOfGoods = tổng totalCost của các allocation trong item`.
- Nếu lượng lô có giá vốn không đủ, checkout rollback và không tạo đơn/không trừ tồn một phần.
- Product stock và quantityRemaining phải được cập nhật trong cùng transaction.
- Không được bán sản phẩm IN_STOCK nếu stock hiển thị còn nhưng không có lô FIFO hợp lệ để phân bổ.

### 13.5. Đồng thời và khóa dữ liệu

Hàm `consumeFifo()` hiện query các lô theo `receivedAt ASC` rồi update quantityRemaining decrement trong transaction; chưa có row lock/conditional decrement chứng minh được khả năng chống oversell khi nhiều transaction đồng thời.

**[TARGET/P0]:** sử dụng row-level locking (`SELECT ... FOR UPDATE`) hoặc conditional atomic update/isolation strategy phù hợp. Các lô phải được khóa theo cùng thứ tự để giảm deadlock. Sau khi khóa phải tính lại số lượng còn lại, kiểm tra đủ tồn và rollback nếu thiếu. Có concurrency tests.

### 13.6. Hàng tồn legacy và COGS

- Catalog/JSON không có giá vốn tồn đầu kỳ.
- Không đoán unitCost.
- Nhập StockLot đầu kỳ đúng số lượng hiện có và unitCost thực tế.
- Nếu OrderItem chưa có giá vốn, báo cáo phải đánh dấu COGS chưa đầy đủ.
- Không lấy `costOfGoods=0` mặc định làm bằng chứng giá vốn bằng 0.
- Không hiển thị lợi nhuận chính xác khi dữ liệu lô/giá vốn chưa hoàn chỉnh.

## 14. Pre-order

### 14.1. Trải nghiệm Customer

- Pre-order được hiển thị tại tab “Sắp mở bán / Pre-order”.
- Có lịch dự kiến về và thông tin campaign khi dữ liệu có.
- Product card, Quick View, Product Detail và Cart giữ `isPreOrder` cùng `preOrderCampaignId`.
- Cart hiển thị nhãn PRE-ORDER.
- Pre-order yêu cầu Customer đăng nhập trước khi checkout.
- Reservation chỉ được tạo khi POST checkout thành công; GET campaigns chỉ đọc dữ liệu.

### 14.2. Campaign model

Các trường hiện có:
- `productId`.
- `title`.
- `depositPercent` (mặc định schema 30; form Admin hiện mặc định 30).
- `maxReservations`.
- `reservedCount`.
- `opensAt`, `closesAt`, `expectedAt`.
- `status`: `OPEN`, `CLOSED`, `ARRIVED`, `CANCELLED`.

Khi tạo campaign, Admin chọn sản phẩm từ danh sách, không yêu cầu nhập Product ID thủ công. Source hiện chỉ cho tạo campaign mới khi không tìm thấy campaign `OPEN` khác của cùng sản phẩm; đổi Product status sang `PRE_ORDER` và giữ stock.

### 14.3. Reservation

Source hiện:
- POST order yêu cầu user session nếu bất kỳ dòng nào là Pre-order.
- Kiểm tra Product status `PRE_ORDER`, campaign ID, quan hệ product, status, opensAt/closesAt.
- Cập nhật reservedCount có điều kiện trong transaction để tránh vượt maxReservations.
- Tạo PreOrderReservation liên kết campaign, Customer, User, Order và OrderItem.
- Ghi customerName, phone, quantity, depositAmount và status string `ORDERED_PAYMENT_PENDING`.
- Không trừ Product.stock, không gọi consumeFifo và không tạo FifoAllocation cho dòng Pre-order tại thời điểm đặt.

### 14.4. Tiền cọc

- Schema có `depositPercent` mặc định 30 và Reservation có `depositAmount`.
- Checkout hiện không tích hợp thu cọc trực tuyến; `depositAmount` là số tiền dự kiến/được tính theo campaign, không phải xác nhận đã nhận tiền.
- QR vẫn đối soát thủ công.
- [OPEN] Cửa hàng cần xác định liệu đặt cọc có bắt buộc không, mức cọc theo campaign, hạn thanh toán, khi hủy có hoàn cọc/khấu trừ hay không.
- Trong khi chưa có chính sách được phê duyệt, không tự động thu cọc, không tự đánh dấu PAID và không tự kết luận mất cọc.

### 14.5. Khi hàng về và fulfilment

**[TARGET]**
1. Nhân viên kho nhận sản phẩm qua PO/nhập kho.
2. Tạo StockLot với unitCost thật.
3. Campaign chuyển `ARRIVED` khi hàng thực tế đã đến và được xác nhận.
4. Admin xử lý danh sách reservation, liên hệ khách và thực hiện đơn/đợt giao theo quy trình được cấu hình.
5. Reservation chỉ được fulfill một lần; cập nhật reservation/order state trong transaction.
6. Khi xuất hàng thật, chạy FIFO/COGS cho phần hàng đã thực hiện; tránh vừa trừ tồn lúc reservation vừa trừ tồn lần nữa lúc fulfill.

**[GAP]** Chưa có endpoint fulfilment hoàn chỉnh; trạng thái reservation hiện là String tự do; cần enum/validation và state machine.

### 14.6. Hủy Pre-order

- Khách gửi yêu cầu hủy, không xóa reservation trực tiếp.
- Admin duyệt/từ chối và ghi lý do.
- Nếu chưa nhận cọc: giảm reservedCount đúng số lượng và chuyển reservation trạng thái hủy.
- Nếu đã nhận cọc: tạo refund workflow; cách hoàn/khấu trừ phải theo chính sách đã công bố.
- Chống giảm quota hai lần khi request lặp.

## 15. Quy trình trạng thái đơn hàng [TARGET ĐÃ CHỌN]

### 15.1. Trạng thái và tác nhân

| Nhãn tiếng Việt | Enum DB hiện có | Ai thực hiện | Ý nghĩa |
|---|---|---|---|
| Đã đặt hàng | `PENDING` | Backend tự ghi nhận | Checkout tạo đơn hợp lệ |
| Đang chuẩn bị hàng | `PACKING` | Backend tự cập nhật | Đơn đã được tiếp nhận vào quy trình chuẩn bị |
| Đang giao | `SHIPPING` | Admin/nhân viên có quyền | Đơn đã được chuyển sang vận chuyển |
| Đã giao | `DELIVERED` | Admin/nhân viên có quyền | Đơn vị vận chuyển/cửa hàng xác nhận đã giao |
| Đã nhận | `COMPLETED` | Khách hàng xác nhận | Khách xác nhận đã nhận hàng |

Các status còn trong enum/schema để lưu lịch sử/tương thích:
- `CONFIRMED` — trạng thái lịch sử/legacy; không đưa thành lựa chọn mới nếu không có yêu cầu khác.
- `CANCELLED` — đơn đã được duyệt hủy.
- `DELIVERY_FAILED` — giao không thành công; chỉ dùng khi có quy trình thực tế.

### 15.2. Luồng chuẩn

```text
Checkout thành công
       │
       ▼
PENDING — Backend ghi nhận
       │
       ▼
PACKING — Backend tự chuyển khi đơn được đưa vào hàng đợi chuẩn bị
       │
       ▼
SHIPPING — Admin cập nhật
       │
       ▼
DELIVERED — Admin cập nhật
       │
       ▼
COMPLETED — Khách xác nhận đã nhận
```

### 15.3. Giới hạn thao tác Admin

- Admin UI chỉ có hai action cập nhật trạng thái giao vận: `SHIPPING` và `DELIVERED`.
- API/validator server cũng chỉ nhận hai action này từ Admin.
- Không cho Admin tùy ý chuyển về PENDING/PACKING/COMPLETED qua endpoint status update.
- Backend ghi trạng thái ban đầu và chuyển PACKING theo rule domain.
- Customer chỉ được gọi confirm received cho chính đơn của mình và chỉ từ `DELIVERED` sang `COMPLETED`.

### 15.4. Chuyển trạng thái và history

- Mỗi thay đổi tạo `OrderStatusHistory` append-only.
- History cần actorUserId/actorType/note/time; schema hiện mới có orderId, status, note, createdAt.
- Validate trạng thái hiện tại trước khi update.
- Không sửa/xóa history đã ghi.
- `SHIPPING` và `DELIVERED` phải ghi actor, timestamp và note.
- Carrier/trackingCode có field trong Order, nhưng không được quảng bá tracking realtime khi chưa có carrier integration.

### 15.5. Điều kiện chuyển PENDING → PACKING

Backend phải quản lý transition này tự động. Đơn được chuyển vào PACKING khi đã qua validation checkout, các dòng hàng sẵn được reserve/đã ghi nhận xuất kho theo thiết kế hiện tại, Pre-order reservation được tạo thành công và order được đưa vào quy trình xử lý.

**[OPEN]** Cửa hàng cần quyết định liệu đơn BANK chưa đối soát có được chuẩn bị song song hay phải chờ payment PAID. Trong khi chưa có quyết định, giữ paymentStatus độc lập với order status; tuyệt đối không tự gán payment PAID.

### 15.6. Hiển thị cho Customer

- Khách xem trạng thái trong profile và `/account/history`.
- Không tạo route/page tracking riêng.
- Status hiển thị dễ hiểu bằng tiếng Việt.
- Review/return actions chỉ mở khi status đã `DELIVERED` hoặc `COMPLETED` và các điều kiện policy liên quan được thỏa mãn.

## 16. Chính sách vận chuyển [TARGET]

### 16.1. Công thức

| Điều kiện | Phí giao hàng |
|---|---:|
| Địa chỉ thuộc vùng nội thành được cấu hình | 0 VND |
| Không thuộc vùng nội thành, subtotal sản phẩm >= 999.000 VND | 0 VND |
| Các trường hợp còn lại | 30.000 VND |

- Ngưỡng miễn phí: 999.000 VND, áp dụng khi subtotal **từ 999.000 VND trở lên**.
- Phí tiêu chuẩn: 30.000 VND.
- Subtotal là tổng giá sản phẩm từ DB tại thời điểm checkout, không bao gồm shipping.
- Discount = 0 trong phạm vi hiện hành.
- Backend là nơi tính ra phí chính thức; client chỉ hiển thị ước lượng/giá trị được server trả.

### 16.2. Vùng nội thành

- Không hard-code tên tỉnh/thành để xác định nội thành.
- Không suy đoán từ mã tỉnh hoặc tên thành phố.
- Danh sách phải được cửa hàng cung cấp cụ thể đến tỉnh/thành + xã/phường/đặc khu hoặc cấu trúc zone tương đương.
- Lưu cấu hình trong `SiteSetting`/`ShippingZone` hoặc model cấu hình chuyên biệt.
- Khi chưa có danh sách chính thức: không tự miễn phí theo nội thành; chỉ xét ngưỡng subtotal >= 999.000; còn lại tính 30.000.
- Order lưu snapshot shippingFee và rule áp dụng để không thay đổi lịch sử khi cấu hình thay đổi.

### 16.3. Source mismatch cần xử lý

- Checkout client và API server hiện miễn phí nếu `provinceName` chứa “Hồ Chí Minh”/“ho chi minh” hoặc subtotal >= 999000.
- Đây là logic toàn tỉnh/thành phố, không phải danh sách phường/xã nội thành đã xác nhận.
- Admin Settings hiện hiển thị phí mặc định 30.000 và ngưỡng 999.000 ở dạng read-only; chưa có CRUD vùng giao hàng.
- Topbar Customer hiện ghi ngưỡng 499K, gây mâu thuẫn với chính sách đích.

**P0:** thay logic miễn ship theo tên tỉnh bằng cấu hình vùng địa chỉ chính thức; đồng bộ checkout UI, Backend, Admin Settings và thông điệp topbar.

## 17. Thanh toán [TARGET]

### 17.1. Phương thức

Chỉ có:
- `COD`: thanh toán khi nhận hàng.
- `BANK`: chuyển khoản ngân hàng qua QR.

### 17.2. Payment status

Enum hiện có:
- `PENDING`
- `PAID`
- `FAILED`
- `REFUNDED`

Quy tắc:
- Order mới tạo có paymentStatus `PENDING`.
- Khách bấm “Đã chuyển” chỉ báo cho cửa hàng; không được cập nhật PAID.
- QR chuyển khoản được đối soát thủ công ở Admin cho đến khi tích hợp cổng/provider có webhook hợp lệ.
- COD chỉ được đánh dấu PAID khi nhân viên xác nhận đã thu tiền/đối soát.
- Refund chỉ được đánh dấu hoàn tất khi đã xác minh tiền thực sự được hoàn.
- Hoàn một phần cần Refund records chi tiết; không gán `REFUNDED` toàn đơn nếu chưa hoàn đủ.

### 17.3. QR

- QR phải được tạo từ thông tin tài khoản nhận tiền thật của cửa hàng.
- Không hard-code bank account/name vào source code.
- Tài khoản nhận tiền cấu hình trong secrets/settings bảo vệ truy cập; UI Admin hiển thị có kiểm soát.
- Nội dung chuyển khoản phải chứa mã đơn duy nhất được tạo ở Backend.
- Không thu thập mật khẩu ngân hàng, OTP hoặc thông tin đăng nhập ngân hàng từ khách.

### 17.4. Cấu trúc dữ liệu thanh toán đích

Schema hiện chưa có Payment model riêng; Order có `paymentMethod` và `paymentStatus`. Nên bổ sung `PaymentTransaction`/`PaymentReconciliation` để lưu:
- orderId;
- method;
- amount VND;
- status;
- reference/mã giao dịch;
- người xác nhận;
- thời điểm xác nhận;
- ghi chú;
- bằng chứng tham chiếu nếu cần và được lưu an toàn.

Refund cần model riêng cho amount, status, method, approvedBy, completedBy, reference và timestamps.

## 18. Hủy đơn, trả hàng và hoàn tiền [TARGET]

### 18.1. Yêu cầu hủy đơn

- Khách được gửi yêu cầu hủy trước khi đơn chuyển sang giao vận.
- Gửi yêu cầu không đồng nghĩa hệ thống lập tức hủy; cần ghi CancellationRequest và quyết định duyệt/từ chối theo quy trình.
- Đơn ở `SHIPPING` hoặc `DELIVERED` không sử dụng luồng hủy trước giao thông thường; chuyển sang ReturnRequest.
- Khi duyệt hủy, backend trong transaction phải cập nhật order, status history, payment/refund, quota pre-order và xử lý kho theo trạng thái thật.
- Không tự hoàn tiền nếu chưa có giao dịch hoàn.

### 18.2. Hoàn kho khi hủy

- Nếu hàng chưa rời kho và lô đã bị trừ, phải tạo bút toán đảo/hoàn allocation vào đúng lô hoặc nghiệp vụ trả kho tương ứng.
- Nếu hàng đã bàn giao hoặc giao thành công, không cộng lại tồn chỉ vì có yêu cầu hủy.
- Không xóa FifoAllocation lịch sử.
- Hoàn kho phải idempotent, tránh cộng tồn nhiều lần.

### 18.3. Trả hàng

- Khách tạo ReturnRequest sau `DELIVERED` hoặc `COMPLETED`.
- Backend xác minh ownership, item thuộc order, quantity trả hợp lệ, trạng thái đơn và thời hạn chính sách.
- Admin duyệt/từ chối/yêu cầu thêm thông tin.
- Hàng phải được nhận và kiểm tra trước khi nhập lại kho.
- Hàng không thể bán lại không được cộng vào tồn bán được.
- Tạo InventoryMovement/lot/return record có reference và actor.

### 18.4. Hoàn tiền

- Refund gắn với Order/Payment/ReturnRequest.
- Lưu amount yêu cầu, amount được duyệt, amount đã hoàn, method, reference, actor và timestamp.
- Giai đoạn đầu có thể hoàn thủ công ngoài hệ thống ngân hàng; Admin chỉ đánh dấu completed sau khi xác minh.
- Refund partial phải có amount riêng và không được giả thành full refund.

### 18.5. Chính sách còn mở

[OPEN] Cửa hàng cần cung cấp:
- Thời hạn nhận yêu cầu đổi trả.
- Nhóm trường hợp được chấp nhận.
- Điều kiện sản phẩm/bao bì/phụ kiện.
- Phí vận chuyển chiều về.
- Trường hợp hoàn toàn phần/một phần.
- Thời hạn và phương thức hoàn tiền.

Không tự đặt thời hạn 7/15/30 ngày trong code. Nội dung topbar hiện có “đổi trả dễ dàng trong 30 ngày” phải được xác nhận hoặc sửa trước production.

## 19. Review và hỗ trợ khách hàng

### 19.1. Review — yêu cầu đích

- Chỉ khách đã mua sản phẩm trong đơn `DELIVERED` hoặc `COMPLETED` mới được tạo review.
- Backend kiểm tra đúng user, order, order item và product.
- Rating từ 1 đến 5.
- Review mới `PENDING`.
- Admin có quyền publish/hide/reject và phản hồi.
- Chỉ `PUBLISHED` được hiển thị công khai.
- Customer chỉ sửa/xóa review của mình theo policy và thời hạn được cấu hình.

**Source hiện:** Model `Review` có productId, customerName, rating, title, content, status, reply; Admin operations có create review, PATCH status/reply. Không có User/Order relationship trên Review và không có Customer review API. Admin create form hiện dùng productId và customerName nhập tay.

**GAP:** verified purchase, ownership, Customer submission và moderation UX phải hoàn thiện.

### 19.2. Support ticket — yêu cầu đích

- Customer tạo ticket từ form `/services` hoặc khu tài khoản.
- Ticket gắn User/Customer nếu đăng nhập; guest ticket lưu thông tin liên hệ.
- Ticket có code, subject, message, orderCode, status, priority.
- Status hiện trong enum: `OPEN`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `RESOLVED`, `CLOSED`.
- Priority: `LOW`, `NORMAL`, `HIGH`, `URGENT`.
- Tin nhắn có senderType, actor, timestamp và nội dung.
- Nhân viên hỗ trợ reply và cập nhật trạng thái theo permission.

**Source hiện:** Admin operations có tạo ticket và cập nhật status/priority; schema có SupportMessage. Customer `/services` chưa gọi API; chưa có route Customer tạo ticket hoặc gửi message.

---

# PHẦN IV — DATABASE VÀ QUY TẮC DỮ LIỆU

## 20. PostgreSQL và Prisma

### 20.1. Database

- PostgreSQL 16 là database local được cấu hình trong `docker-compose.yml`.
- ORM: Prisma 6.19.
- Schema: `apps/admin/prisma/schema.prisma`.
- Seed: `apps/admin/prisma/seed.ts`.
- Product seed: `apps/admin/prisma/products.json`.

### 20.2. Ràng buộc chung

- Tiền lưu dưới dạng số nguyên VND; Prisma hiện dùng `Int` trên các trường tiền. Cần đánh giá giới hạn `Int` trước khi dữ liệu doanh thu/giá trị tồn tăng lớn; khi cần migration sang `BigInt`/Decimal nguyên tắc không dùng float.
- Số lượng là số nguyên; không âm với tồn kho và số lượng nhận còn lại.
- SKU, slug, mã đơn, mã PO, mã supplier, lot code, ticket code và expense code cần unique theo nghiệp vụ.
- Foreign key bảo vệ quan hệ; không xóa cascade dữ liệu lịch sử tài chính/đơn hàng trong luồng vận hành.
- Cần index trên status + createdAt; customerId + createdAt; productId + receivedAt; productId + review status; email/phone/SKU/code.
- Với mọi field JSON, chỉ lưu dữ liệu đã validate; không lưu secret.

## 21. Prisma model hiện có

### 21.1. Identity và User

**`User` → `users`**

Các trường: `id`, `name`, `email` unique, `username` nullable unique, `passwordHash`, `phone`, `provinceCode`, `province`, `wardCode`, `ward`, `streetAddress`, `role` enum UserRole (default CUSTOMER), `isActive`, `createdAt`, `updatedAt`.

Relations: Orders, AuditLogs, UserRoleAssignments, SupportTickets, PreOrderReservations.

**Ghi chú:** `User.role` là enum legacy `ADMIN/STAFF/CUSTOMER`. Đây vẫn là trường được Auth sử dụng hiện nay; RoleDefinition/Permission là lớp dynamic bổ sung nhưng chưa enforce toàn diện.

### 21.2. Catalog

**`Category` → `categories`**: id, name unique, slug unique, products, createdAt.

**`Brand` → `brands`**: id, name unique, slug unique, products.

**`Product` → `products`**:
- id, sku unique, slug unique, name, description.
- `nameEn`, `descriptionEn` còn trong schema nhưng giao diện hiện hành chỉ tiếng Việt.
- brandId/categoryId nullable.
- price Int, oldPrice Int nullable, stock Int default 0.
- status enum ProductStatus, soldCount, featured, imageKey, specs Json.
- Relations: OrderItems, InventoryMovements, StockLots, PurchaseOrderItems, PreOrderCampaigns, Reviews.
- Index: categoryId + status; brandId.

### 21.3. Customer và Order

**`Customer` → `customers`**:
- id, name, email nullable unique, phone, address.
- provinceCode/province, wardCode/ward, streetAddress.
- totalSpent Int default 0.
- Relations: Orders, SupportTickets, PreOrderReservations, VoucherUsages.
- Index email và phone.

**`Order` → `orders`**:
- id, code unique.
- customerId bắt buộc; userId nullable.
- status OrderStatus default PENDING.
- paymentMethod PaymentMethod default COD; paymentStatus PaymentStatus default PENDING.
- subtotal, shippingFee, discount, total.
- recipientName, recipientPhone, recipientEmail.
- shippingAddress, customerNote, internalNote.
- carrier, trackingCode (field có nhưng không chứng minh đã tích hợp carrier).
- Relations: items, statusHistory, voucherUsage, preorderReservations.
- Index status + createdAt; customerId + createdAt.

**`OrderItem` → `order_items`**:
- id, orderId, productId nullable.
- productName và SKU snapshot.
- unitPrice, quantity, lineTotal, costOfGoods default 0.
- isPreOrder, preOrderCampaignId.
- Relations PreOrderCampaign, PreOrderReservation, FifoAllocations.
- Current relation Order delete cascade; cần xem xét bảo vệ dữ liệu lịch sử trước khi production.

**`OrderStatusHistory` → `order_status_history`**:
- id, orderId, status, note, createdAt.
- Chưa có actorUserId/actorType; cần bổ sung để truy vết ai cập nhật.

### 21.4. Inventory/FIFO

**`InventoryMovement` → `inventory_movements`**:
- id, productId, quantityChange, reason, referenceCode, createdAt.
- Chưa có actor, unitCost, lot reference hoặc idempotency key.

**`StockLot` → `stock_lots`**:
- id, productId, supplierId nullable, purchaseOrderItemId nullable.
- lotCode unique, receivedAt default now.
- quantityReceived, quantityRemaining, unitCost.
- Index productId + receivedAt.

**`FifoAllocation` → `fifo_allocations`**:
- id, stockLotId, orderItemId, quantity, unitCost, totalCost, createdAt.
- Cần giữ lịch sử phân bổ; không xóa khi hoàn/hủy.

### 21.5. Supplier/Purchase Order

**`Supplier` → `suppliers`**: name, code unique, contactName, email, phone, address, note, isActive, StockLots, PurchaseOrders, createdAt, updatedAt.

**`PurchaseOrder` → `purchase_orders`**: code unique, supplierId, status, orderedAt, expectedAt, receivedAt, note, items, createdAt.

**`PurchaseOrderItem` → `purchase_order_items`**: purchaseOrderId, productId, quantityOrdered, quantityReceived, unitCost, StockLots.

### 21.6. Pre-order

**`PreOrderCampaign` → `preorder_campaigns`**:
- productId, title, depositPercent default 30.
- maxReservations nullable, reservedCount default 0.
- opensAt, closesAt, expectedAt.
- status PreOrderStatus.
- Relations reservations/orderItems.

**`PreOrderReservation` → `preorder_reservations`**:
- campaignId, customerId nullable, userId nullable, orderId nullable, orderItemId nullable unique.
- customerName, phone, quantity, depositAmount.
- status String default `RESERVED`.
- createdAt.

**GAP:** reservation status String tự do; cần enum/state validation, event transition, cancel/fulfilment history và idempotency.

### 21.7. Support/Review

**`SupportTicket` → `support_tickets`**: code unique, customerId/userId nullable, customerName, email, phone, orderCode, subject, message, status, priority, messages, createdAt, updatedAt.

**`SupportMessage` → `support_messages`**: ticketId, senderType String, message, createdAt.

**`Review` → `reviews`**: productId, customerName, rating, title, content, status, reply, createdAt, updatedAt; index productId + status.

### 21.8. RBAC

**`RoleDefinition` → `role_definitions`**: name unique, description, assignments, permissions.

**`Permission` → `permissions`**: key unique, description, roles.

**`RolePermission` → `role_permissions`**: composite key roleId + permissionId.

**`UserRoleAssignment` → `user_role_assignments`**: composite key userId + roleId.

### 21.9. Finance/Settings/Audit

**`Expense` → `expenses`**: code unique, category, description, amount, occurredAt, createdAt.

**`SiteSetting` → `site_settings`**: key primary key, value Json, updatedAt.

**`AuditLog` → `audit_logs`**: userId nullable, action, entity, entityId nullable, details Json, createdAt; index createdAt.

### 21.10. Legacy models giữ để bảo toàn dữ liệu

**`Promotion`, `Coupon`, `VoucherUsage`** và các trường discount cũ trong Order được giữ trong schema để không phá database lịch sử.

- Không có UI quản lý coupon/voucher trong phạm vi hiện hành.
- Không có API áp coupon ở checkout hiện hành.
- Discount checkout mới = 0.
- Không xóa table cũ bằng migration thủ công nếu database đã có dữ liệu.
- Không khôi phục coupon chỉ vì model vẫn tồn tại.

## 22. Enum hiện có trong Prisma

| Enum | Values |
|---|---|
| `UserRole` | `ADMIN`, `STAFF`, `CUSTOMER` |
| `ProductStatus` | `IN_STOCK`, `PRE_ORDER`, `OUT_OF_STOCK` |
| `OrderStatus` | `PENDING`, `CONFIRMED`, `PACKING`, `SHIPPING`, `DELIVERED`, `COMPLETED`, `CANCELLED`, `DELIVERY_FAILED` |
| `PaymentMethod` | `COD`, `BANK` |
| `PaymentStatus` | `PENDING`, `PAID`, `FAILED`, `REFUNDED` |
| `PreOrderStatus` | `OPEN`, `CLOSED`, `ARRIVED`, `CANCELLED` |
| `PurchaseOrderStatus` | `DRAFT`, `SENT`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED` |
| `TicketStatus` | `OPEN`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `RESOLVED`, `CLOSED` |
| `TicketPriority` | `LOW`, `NORMAL`, `HIGH`, `URGENT` |
| `ReviewStatus` | `PENDING`, `PUBLISHED`, `HIDDEN`, `REJECTED` |

## 23. Database model cần bổ sung/điều chỉnh để đạt yêu cầu

Tất cả thay đổi phải additive và được rà soát dữ liệu trước khi migration.

| Model/nhóm | Bổ sung/điều chỉnh đề xuất | Lý do |
|---|---|---|
| OrderStatusHistory | actorUserId, actorType, note/reason chuẩn hóa | Audit trạng thái |
| PaymentTransaction | amount, method, status, reference, reconciledBy, reconciledAt | Đối soát QR/COD |
| CancellationRequest | orderId, customerId, reason, status, reviewedBy, timestamps | Duyệt hủy |
| ReturnRequest/Item | order, item, qty, reason, evidence, status, inspection data | Trả hàng |
| Refund | order/payment/return, amount, status, approved/completed actor, reference | Hoàn tiền toàn phần/một phần |
| ShippingZone/Policy | province/ward codes, fee, free threshold, active | Vận chuyển theo vùng cấu hình |
| PreOrderReservation | enum status, cancelledAt, fulfilledAt, payment/deposit detail | State machine Pre-order |
| InventoryMovement | actor, source lot/reference, idempotency key, movement type | Truy vết kho |
| FifoAllocation | unique/idempotent reference nếu phù hợp | Chống phân bổ lặp |
| Review | userId, orderItemId, verifiedPurchase flag/constraint | Chỉ đánh giá đã mua |
| SupportMessage | userId/actorId, sender type enum | Truy vết hội thoại |
| Idempotency | request key, scope, response/reference | Chống tạo đơn/nhận hàng/refund lặp |
| AuditLog | actor, IP/requestId có kiểm soát, filtered details | Audit nghiệp vụ |

Không bắt buộc dùng đúng tên model này nếu dự án có naming convention khác; phải giữ đủ khả năng nghiệp vụ.

---

# PHẦN V — API SPECIFICATION

## 24. Quy ước API chung

- Prefix Customer: `/api/store/*`.
- Prefix Admin: `/api/admin/*`.
- Auth Admin: `/api/auth/*`.
- Giao thức: JSON UTF-8.
- Xác thực bằng cookie session HttpOnly.
- Mọi dữ liệu nhạy cảm và nghiệp vụ phải được xác thực ở server.
- Pagination/filter/sort cần giới hạn và allowlist.
- Không trả SQL, stack trace, AUTH_SECRET, passwordHash hoặc thông tin nội bộ ra client.
- Status code mục tiêu: 200, 201, 400, 401, 403, 404, 409, 422, 429, 500.
- Hiện một số route đang gom mọi exception thành HTTP 400; cần chuẩn hóa lỗi theo loại validation, conflict và server failure.

## 25. Customer API hiện có trong source

| Method | Endpoint | Auth | Hành vi source hiện tại | Đích/ghi chú |
|---|---|---|---|---|
| POST | `/api/store/auth/register` | Public | Validate, hash password, tạo User/Customer, tạo session | Giữ và harden |
| POST | `/api/store/auth/login` | Public | Login bằng username/email và password | Thêm rate limit |
| POST | `/api/store/auth/logout` | Customer cookie | Xóa session cookie | Giữ |
| GET | `/api/store/auth/me` | Customer cookie | Trả user và Customer profile | Giữ; giới hạn field trả về |
| PATCH | `/api/store/auth/me` | Customer cookie | Cập nhật name/phone/address trong transaction | Giữ; audit nếu cần |
| GET | `/api/store/products` | Public | Catalog từ DB, tìm name/SKU, filter category, kèm campaign mở | Hoàn thiện filter/pagination/cache |
| GET | `/api/store/preorders` | Public | Campaign OPEN và product PRE_ORDER | Giữ; chỉ đọc |
| GET | `/api/store/orders` | Customer cookie | Lấy orders theo `userId` hiện tại | Giữ; không lộ đơn người khác |
| POST | `/api/store/orders` | Public với đơn thường; login bắt buộc nếu có Pre-order | Validate payload, tạo Customer/Order/Items, phí ship, FIFO hoặc reservation | P0 hoàn thiện server price, shipping config, idempotency, transition |

## 26. Admin API hiện có trong source

| Method | Endpoint | Auth hiện tại | Mục đích |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Admin login |
| POST | `/api/auth/logout` | Admin cookie | Logout |
| GET | `/api/admin/dashboard` | Admin/Staff session | Dashboard stats |
| GET | `/api/admin/products` | Admin/Staff session | Search/filter products |
| POST | `/api/admin/products` | Admin/Staff session | Tạo product |
| PATCH | `/api/admin/products/:id` | Admin/Staff session | Sửa product |
| DELETE | `/api/admin/products/:id` | Admin role | Xóa product hiện tại; cần cân nhắc archive |
| GET | `/api/admin/orders` | Admin/Staff session | Search/filter orders |
| PATCH | `/api/admin/orders/:id` | Admin/Staff session | Chỉ nhận status SHIPPING/DELIVERED theo Zod |
| GET | `/api/admin/customers` | Admin/Staff session | Customer lookup |
| GET | `/api/admin/inventory` | Admin/Staff session | Products, 50 movements mới, 100 lots |
| POST | `/api/admin/inventory` | Admin/Staff session | Điều chỉnh/nhập kho |
| POST | `/api/admin/inventory/opening-lots` | Admin/Staff session | Tạo lô đầu kỳ FIFO |
| POST | `/api/admin/purchase-orders` | Admin/Staff session | Tạo PO |
| POST | `/api/admin/purchase-orders/:id/receive` | Admin/Staff session | Nhận một phần/toàn PO |
| GET | `/api/admin/operations` | Admin/Staff session | Trả suppliers, PO, preorder, tickets, reviews, roles, expenses |
| POST | `/api/admin/operations` | Admin/Staff session | Tạo supplier/expense/ticket/review/preorder theo resource |
| PATCH | `/api/admin/operations/:resource/:id` | Admin/Staff session | Update ticket/review/supplier/preorder |
| GET | `/api/admin/analytics` | Admin/Staff session | Doanh thu/ngày 30 ngày |
| GET | `/api/admin/finance` | Admin/Staff session | Doanh thu, COGS, expense, profit |
| GET | `/api/admin/roles` | Admin role | Đọc role, assignments và user |
| POST | `/api/admin/roles` | Admin role | Tạo role, permission keys, assign user |
| PATCH | `/api/admin/roles/:id` | Admin role | Gán/bỏ gán user vào role |

## 27. API cần bổ sung để hoàn thành nghiệp vụ

Các endpoint sau là **đề xuất đích**, không có nghĩa archive hiện đã có chúng.

| Method | Endpoint đề xuất | Mục đích/validation chính |
|---|---|---|
| GET | `/api/store/orders/:id` hoặc `/:code` | Chi tiết đơn thuộc session; ownership check |
| POST | `/api/store/orders/:id/confirm-received` | Chỉ `DELIVERED` → `COMPLETED`, chủ đơn |
| POST | `/api/store/orders/:id/cancel-requests` | Gửi yêu cầu hủy khi đủ điều kiện |
| POST | `/api/store/orders/:id/return-requests` | Tạo ReturnRequest sau giao/nhận |
| POST | `/api/store/orders/:id/reviews` | Review verified purchase |
| POST | `/api/store/support/tickets` | Gửi ticket từ `/services` |
| GET | `/api/store/support/tickets` | Ticket của tài khoản |
| POST | `/api/store/support/tickets/:id/messages` | Gửi tin nhắn vào ticket |
| GET | `/api/store/wishlist` | Đọc favorite đồng bộ server nếu bật persistence |
| PUT/DELETE | `/api/store/wishlist/:productId` | Thêm/bỏ yêu thích |
| POST | `/api/admin/orders/:id/cancellation-requests/:requestId/review` | Duyệt/từ chối hủy |
| POST | `/api/admin/returns/:id/review` | Duyệt/từ chối trả hàng |
| POST | `/api/admin/returns/:id/receive` | Xác nhận nhận/kiểm tra hàng trả |
| POST | `/api/admin/refunds/:id/complete` | Đánh dấu hoàn tiền sau xác minh |
| GET/POST | `/api/admin/payments/reconciliation` | Danh sách và xác nhận giao dịch thủ công |
| GET/PUT | `/api/admin/settings/shipping` | Quản lý ngưỡng/phí/vùng miễn phí |
| GET/PUT | `/api/admin/settings/payment` | Cấu hình QR/payment account an toàn |
| POST | `/api/admin/preorders/:id/fulfill` | Fulfil reservation/campaign đã về hàng |
| GET/POST | `/api/admin/inventory/adjustments` | Điều chỉnh tồn có lý do/audit |
| GET/POST | `/api/admin/staff` | Quản lý staff account |
| GET/POST/PATCH | `/api/admin/roles/*` | Quản lý role/permission đầy đủ |
| GET | `/api/admin/audit-logs` | Tìm audit theo actor/entity/action/date |

## 28. API payload và bảo vệ dữ liệu

### 28.1. Checkout input

Payload hiện gửi `code`, người nhận, địa chỉ, method và items (`sku`, `quantity`, `isPreOrder`, `preOrderCampaignId`). Target:
- Backend nên tự tạo `code`; không tin order code do client gửi.
- Thêm idempotency key.
- Không nhận giá từ client làm dữ liệu quyết định.
- Không nhận stock, unitCost, costOfGoods, shippingFee, total, discount hoặc paymentStatus do client áp đặt.
- Re-read Product/Campaign và tính lại mọi số liệu trong transaction.

### 28.2. Validation

- Quantity là integer > 0; có upper bound cấu hình.
- SKU phải tồn tại và status phù hợp.
- Pre-order campaign phải khớp Product và đang mở.
- Address codes và names phải nhất quán với dataset đã tải/chọn; không cho phép name tự sửa nhưng giữ code cũ.
- Email/phone validate.
- Admin input phải Zod/schema validate ở server, không chỉ dùng HTML required.

### 28.3. Error response mục tiêu

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Sản phẩm không đủ tồn kho.",
    "requestId": "..."
  }
}
```

Không trả thông tin nội bộ về SQL hoặc stack. Mỗi lỗi nghiệp vụ có error code ổn định để UI hiển thị.

---

# PHẦN VI — ĐỊA CHỈ, AUTH, RBAC VÀ BẢO MẬT

## 29. Địa chỉ Việt Nam

### 29.1. Cấu trúc form

Form sử dụng:
1. Tỉnh/thành phố.
2. Xã/phường/đặc khu.
3. Số nhà, tên đường.

Không còn cấp quận/huyện trong form hiện hành.

### 29.2. Nguồn dữ liệu

Theo `docs-project/ADDRESS-DATA-SOURCE.md` và code `vietnam-address-fields.tsx`:
- Base: `https://diachiviet.com/api/v1`.
- Tỉnh/thành: `/tinh.json`.
- Xã/phường: `/xa/{provinceSlug}.json`.
- Dataset tài liệu ghi nhận được xây ngày 05/11/2026, theo văn bản có hiệu lực đến 20/09/2026; gồm 34 tỉnh/thành và 3.321 đơn vị cấp xã.
- License được ghi là CC BY 4.0; credit: Địa Chỉ Việt (diachiviet.com), dữ liệu mở đơn vị hành chính.

Component:
- Tải tỉnh trước.
- Khi chọn tỉnh, chỉ tải danh sách phường/xã của tỉnh đó.
- Tìm kiếm hỗ trợ có dấu/không dấu.
- Có loading/error/retry state.
- Khi đổi tỉnh, reset ward code/name.
- Khi clear tỉnh, xóa cả province và ward.

### 29.3. Quy tắc lưu dữ liệu

User và Customer lưu provinceCode/name, wardCode/name và streetAddress. Address text được kết hợp để hiển thị.

**Yêu cầu:** code và tên phải đồng bộ; danh mục cần refresh khi dữ liệu hành chính thay đổi. Dataset chỉ là dữ liệu tham khảo theo license và phiên bản nêu trên; nguồn thẩm quyền nhà nước là căn cứ cuối cùng.

## 30. Xác thực và session

### 30.1. Customer

- JWT ký bằng jose HS256; cookie `toyverse_customer_session`.
- Thời hạn 30 ngày.
- Payload có subject user ID và kind `customer`.
- `getCustomerSession()` xác minh JWT và truy vấn DB để bảo đảm User còn active và role CUSTOMER.
- Password hash bcrypt 12 rounds.

### 30.2. Admin

- JWT cookie `toyverse_admin_session`.
- Thời hạn 8 giờ.
- Payload có email, role, name và subject user ID.
- `getSession()` verify JWT và truy vấn DB user active, role ADMIN/STAFF.

### 30.3. Lưu ý bảo mật hiện tại

- `auth.ts` và `customer-auth.ts` có fallback secret `development-only-change-this-secret` nếu `AUTH_SECRET` thiếu. **P0:** production phải fail closed khi thiếu secret; không được dùng fallback.
- Middleware kiểm tra cookie presence để chặn route Admin; API handler tiếp tục xác minh session qua `getSession()`. Phải giữ server-side verification ở mọi API.
- Logout JWT stateless bằng cách xóa cookie; nếu cần revoke session ngay trên server, bổ sung session version/denylist hoặc session record.
- Không lưu password/token trong localStorage.
- Cache `toyverse-session` hiện chỉ phục vụ header UI, không được dùng làm chứng thực.

## 31. RBAC — phân quyền chức năng

### 31.1. Vai trò nghiệp vụ mục tiêu

| Vai trò | Mục đích |
|---|---|
| Chủ cửa hàng | Toàn quyền hệ thống |
| Quản trị viên | Quản lý phần lớn vận hành; không mặc định được sửa owner/secrets tối cao |
| Nhân viên bán hàng | Đơn hàng, khách hàng và giao vận được phân công |
| Nhân viên kho | Sản phẩm/kho/nhập xuất/PO |
| Nhân viên hỗ trợ | Ticket, trao đổi hỗ trợ, moderation review theo quyền |

### 31.2. Permission keys baseline

**Dashboard:** `dashboard.read`.

**Products:** `products.read`, `products.create`, `products.update`, `products.archive`.

**Orders:** `orders.read`, `orders.status.shipping`, `orders.status.delivered`, `orders.cancel.review`, `orders.return.review`.

**Customers:** `customers.read`, `customers.update`.

**Payments/refunds:** `payments.read`, `payments.reconcile`, `refunds.read`, `refunds.approve`, `refunds.mark_completed`.

**Inventory:** `inventory.read`, `inventory.receive`, `inventory.adjust`, `inventory.issue`, `inventory.return_receive`.

**Supplier/PO:** `suppliers.read`, `suppliers.manage`, `purchase_orders.read`, `purchase_orders.manage`, `purchase_orders.receive`.

**Pre-order:** `preorders.read`, `preorders.manage_campaign`, `preorders.cancel_review`, `preorders.fulfill`.

**Support/reviews:** `support.read`, `support.reply`, `support.manage`, `reviews.read`, `reviews.moderate`, `reviews.reply`.

**Finance:** `finance.read`, `expenses.read`, `expenses.manage`.

**Staff/settings/audit:** `staff.read`, `staff.manage`, `roles.read`, `roles.manage`, `settings.shipping.manage`, `settings.payment.manage`, `audit.read`.

### 31.3. Permission mapping

- Chủ cửa hàng: toàn bộ permission.
- Quản trị viên: quyền vận hành, trừ quyền owner, secret và quyền chủ cửa hàng giới hạn.
- Nhân viên bán hàng: dashboard, orders, customers; status actions nếu được cấp; không tự duyệt refund mặc định.
- Nhân viên kho: products.read, inventory.*, suppliers.read, purchase_orders.* theo nhiệm vụ.
- Nhân viên hỗ trợ: support.*, reviews.* theo nhiệm vụ; không truy cập tài chính hoặc chỉnh tồn.

### 31.4. Trạng thái source

- Có `RoleDefinition`, `Permission`, `RolePermission`, `UserRoleAssignment` và trang `/admin/staff` tạo role/permission và gán user.
- API `/api/admin/roles` giới hạn theo legacy role `ADMIN`.
- Hầu hết API Admin còn lại mới kiểm tra user session ADMIN/STAFF; chưa enforce permission granular cho từng action.
- Các dynamic permission hiện chưa được kiểm tra bởi tất cả route.

**P0:** triển khai `requirePermission(key)` phía server cho từng route/action. Frontend chỉ ẩn/hiện menu theo permissions đã nạp; không được xem UI gating là bảo mật. Default deny. Bảo vệ tài khoản owner cuối cùng không bị tự khóa/xóa.

## 32. Security requirements

- Password hash mạnh; không lưu plaintext.
- AUTH_SECRET bắt buộc, entropy cao, riêng từng môi trường.
- Cookie HttpOnly, Secure production, SameSite phù hợp, path/domain được kiểm soát.
- HTTPS production.
- CORS allowlist chính xác `CUSTOMER_ORIGIN`; không wildcard khi credentials.
- Kiểm tra Origin/CSRF cho request thay đổi dữ liệu qua cookie.
- Rate limit login/register/forgot password/support/payment-sensitive endpoints.
- Không tiết lộ email tồn tại hoặc nội dung credential qua error không cần thiết.
- Validate và normalize input ở server.
- Prisma parameterized query; không nối SQL không an toàn.
- Sanitize nội dung user-generated để tránh XSS.
- Object-level authorization: khách chỉ truy cập Order/Review/Ticket của mình.
- API Admin áp dụng RBAC cho từng action.
- Audit thao tác nhạy cảm: đổi giá, tồn kho, status đơn, payment reconcile, refund, role, settings.
- Log không chứa password, token, AUTH_SECRET, OTP hoặc bank login details.
- Backup database có kiểm soát truy cập/mã hóa.
- Security headers/CSP phù hợp.
- Không xem CORS là cơ chế authentication/authorization.

---

# PHẦN VII — GIAO DỊCH, TÍNH NHẤT QUÁN VÀ VẬN HÀNH

## 33. Transaction bắt buộc

Các thao tác sau phải atomic, rollback toàn bộ khi lỗi:

1. Tạo Order + OrderItems + status history + Customer relation.
2. Checkout hàng sẵn + FIFO allocation + stock decrement + movement.
3. Checkout Pre-order + reservedCount increment + PreOrderReservation.
4. Nhận PO + update quantityReceived + Product.stock + StockLot + InventoryMovement + PO status.
5. Hủy đơn + status history + giải phóng stock/quota + payment/refund.
6. Nhận hàng trả + return record + inventory movement + stock lot.
7. Đối soát payment + payment status + actor + audit.
8. Refund approval/completion + refund record + payment totals + audit.
9. Thay đổi role/permission assignment + audit.

## 34. Concurrency và idempotency

Phải có chiến lược chống race condition cho:
- Hai checkout cùng mua lượng tồn cuối.
- Nhiều khách cùng đặt suất Pre-order cuối.
- Hai nhân viên nhận cùng một phần PO.
- Hai lần cập nhật cùng một order status.
- Double-submit checkout.
- Ghi nhận đối soát/refund nhiều lần.
- Hủy reservation hai lần.
- Nhập lại hàng trả hai lần.

Yêu cầu:
- Idempotency key hoặc unique business reference với checkout/receive/refund/return.
- Atomic conditional update/row locks thích hợp.
- Các transaction lock theo thứ tự thống nhất.
- Không retry một nghiệp vụ tài chính/kho mà không có idempotency.
- Ghi requestId/correlationId để truy vết.

## 35. Invariant dữ liệu

- `Product.stock` không âm.
- `StockLot.quantityRemaining` nằm trong `[0, quantityReceived]`.
- Tổng `FifoAllocation.quantity` cho lô không vượt lượng nhận của lô.
- `OrderItem.costOfGoods` khớp tổng allocation của item cho dòng hàng sẵn.
- Reservation active của campaign đối chiếu được `reservedCount`.
- `PurchaseOrderItem.quantityReceived` không vượt `quantityOrdered`, trừ khi có luồng nhận vượt được phê duyệt/audit.
- Payment amount và refund amount không vượt số phải trả/được phép hoàn.
- Không có PaymentStatus PAID chỉ từ client request.
- Order status và payment status là hai trục độc lập.
- Order snapshot price/shipping không thay đổi khi Product/ShippingPolicy thay đổi sau đó.
- Không xóa dữ liệu lịch sử đã dùng để tính giá vốn/doanh thu.

## 36. Audit log

Các event bắt buộc audit:
- Tạo/sửa/archive sản phẩm.
- Điều chỉnh tồn, nhập/xuất kho, nhận PO, lô đầu kỳ.
- Tạo/sửa/đóng Pre-order campaign, cancel/fulfil reservation.
- Cập nhật trạng thái đơn.
- Duyệt hủy/return.
- Payment reconciliation và refund.
- Tạo/sửa chi phí.
- Duyệt/ẩn/reject review.
- Thay đổi role/permission/staff.
- Thay đổi Shipping/Payment settings.

Mỗi record nên có actor userId, action, entity, entityId, timestamp, details đã lọc PII, requestId. Audit là append-only với ứng dụng thông thường.

## 37. Tài chính

### 37.1. Revenue

Cần phân biệt:
- Giá trị đơn đặt.
- Doanh thu đủ điều kiện ghi nhận.
- Tiền đã thu.
- Tiền hoàn.
- Doanh thu thuần.

Không coi order `PENDING` hoặc QR chưa đối soát là tiền đã thu. Đơn canceled/delivery failed/refund phải được xử lý theo định nghĩa báo cáo đã thống nhất.

### 37.2. COGS và Profit

- COGS từ FIFO allocation snapshot.
- Gross profit = net revenue - COGS.
- Net after expense = gross profit - expenses.
- Cần loại trừ/đảo bút toán cho hàng trả lại/hủy theo trạng thái thực tế.
- Nếu tồn đầu kỳ chưa có giá vốn, báo cáo phải có warning/incomplete marker.
- Không ghi nhận lợi nhuận chính xác khi còn order item thiếu giá vốn.

### 37.3. Expense

- Mỗi Expense có code, category, description, amount VND, occurredAt.
- Thao tác tạo/sửa cần permission và audit.
- Thay đổi chi phí đã ghi nhận phải có history/bút toán điều chỉnh; không xóa cứng tùy tiện.

---

# PHẦN VIII — MÔI TRƯỜNG, MIGRATION VÀ TRIỂN KHAI

## 38. Biến môi trường

### 38.1. Admin/API `.env`

Các biến trong `.env.example`:

| Biến | Mục đích | Quy định |
|---|---|---|
| `DATABASE_URL` | Kết nối PostgreSQL | Khác nhau theo local/staging/production |
| `AUTH_SECRET` | Ký JWT session | Bắt buộc, mạnh, không dùng giá trị mẫu |
| `ADMIN_EMAIL` | Email tài khoản Admin seed | Chỉ cho môi trường khởi tạo; không hard-code tài khoản chung |
| `ADMIN_PASSWORD` | Password Admin seed | Mật khẩu mạnh, không dùng demo ở production |
| `CUSTOMER_ORIGIN` | Origin Customer cho CORS | Exact allowlist |
| `ADMIN_PUBLIC_URL` | Public URL Admin/API | HTTPS production |
| `CUSTOMER_PUBLIC_URL` | Public URL Customer | HTTPS production |

### 38.2. Customer `.env.local`

- `NEXT_PUBLIC_TOYVERSE_API_URL`: URL Backend API, local `http://localhost:3001`, production dự kiến `https://admin.toyverse.vn`.
- Chỉ đưa biến public cần thiết vào `NEXT_PUBLIC_`; không để secret ở Customer.

### 38.3. Docker local

`docker-compose.yml` hiện sử dụng `postgres:16-alpine`, container `toyverse-postgres`, database `toyverse`, volume `toyverse_pgdata`, port `5432`.

Credential mặc định hiện nằm trong file compose để phát triển local. Không dùng trực tiếp ở production; cần secret riêng, network policy và không expose DB port công khai.

## 39. Khởi động local theo source

Yêu cầu Node.js 20 LTS trở lên, npm, Docker Desktop.

1. Vào đúng repository root.
2. Chạy `docker compose up -d`.
3. Copy `apps/admin/.env.example` sang `.env`, cập nhật `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CUSTOMER_ORIGIN`.
4. Trong `apps/admin`: `npm install`, `npx prisma validate`, `npx prisma generate`.
5. Đồng bộ schema/migration theo trạng thái database; với DB mới/local có thể dùng quy trình trong README. Trước DB có dữ liệu phải backup và review.
6. Chạy seed sau khi review `seed.ts`.
7. Chạy `npm run dev` trong Admin, port 3001.
8. Copy `apps/customer/.env.example` sang `.env.local`, đặt API URL.
9. Trong Customer chạy `npm install`, `npm run dev`, port 3000.
10. Không đóng process Admin/API trong lúc sử dụng Customer.

Tài khoản demo trong `.env.example` chỉ dành cho local. Phải thay password/secret trước khi public.

## 40. Migration strategy

- Schema hiện có Prisma nhưng archive không chứa thư mục migration history rõ ràng; không thể coi `db push` là migration history production.
- Trước mọi schema change trên database có dữ liệu: backup và restore test.
- Ưu tiên Prisma migrate có version, migration review và staging.
- Không chạy `prisma migrate reset` trên database có dữ liệu.
- Không xóa Docker volume.
- Không chạy destructive SQL/truncate/drop nếu chưa có quyết định.
- `prisma db push` chỉ dùng theo quy trình phù hợp (local/DB mới hoặc đã backup/review), không thay thế versioned migration production.
- Seed idempotent; không ghi đè Product đã tồn tại.
- Migration cần kiểm tra unique conflicts, nullability, orphan rows, foreign key và index.
- Có rollback/forward-fix note.

## 41. Production subdomain

- `toyverse.vn` → Customer app.
- `admin.toyverse.vn` → Admin app và Backend API.
- DNS A/AAAA/CNAME trỏ tới hosting/reverse proxy.
- Bật TLS cho cả hai hostname.
- Customer gọi API qua `https://admin.toyverse.vn`.
- Admin `CUSTOMER_ORIGIN=https://toyverse.vn`.
- Secrets riêng cho production.
- Không expose PostgreSQL public.
- Cấu hình backup tự động, monitoring và alerting.
- Smoke test Customer, Admin, CORS, cookie cross-subdomain, order, payment và inventory sau deploy.

## 42. External services cần cấu hình

| Dịch vụ | Trạng thái trong source | Yêu cầu |
|---|---|---|
| PostgreSQL | Có Docker local | Production DB riêng |
| Địa chỉ Việt Nam | Fetch dataset Địa Chỉ Việt | Có cache/retry/fallback; cập nhật version |
| QR VietQR image | UI tạo ảnh QR từ URL | Xác nhận bank settings; không phải payment verification |
| Bank reconciliation | Thủ công | Admin nhập reference/amount/actor |
| Email | Chưa tích hợp | Cần provider nếu gửi receipt/reset password |
| SMS | Chưa tích hợp | Chỉ dùng nếu có yêu cầu và provider |
| Shipping carrier | Chưa tích hợp | Cần provider, credentials, label/webhook nếu muốn tracking |
| Refund provider | Chưa tích hợp | Tạm xử lý manual, đánh dấu sau xác minh |

---

# PHẦN IX — GAP ANALYSIS, KIỂM THỬ VÀ NGHIỆM THU

## 43. Ma trận triển khai hiện tại so với yêu cầu đích

| Hạng mục | Source hiện tại | Yêu cầu đích | Trạng thái |
|---|---|---|---|
| Customer/Admin tách app | Có | Giữ nguyên | SOURCE |
| Backend/API trong Admin app | Có | Dùng chung Customer/Admin | SOURCE |
| PostgreSQL + Prisma | Có schema/config | Hoàn thiện migration & kiểm thử DB thật | GAP kiểm chứng |
| 56 sản phẩm, SKU khớp | Có; CHECK-REPORT xác nhận | Bảo toàn catalog | SOURCE PASS tĩnh |
| Tiếng Việt/VND | Có | Giữ VI/VND | SOURCE |
| Coupon/voucher UI/API | Đã gỡ; model lịch sử còn | Không đưa lại | OUT OF SCOPE |
| Tracking page riêng | Không có | Không tạo | OUT OF SCOPE |
| Homepage showcase 3 tabs | Có | Giữ | SOURCE |
| Quick View | Có, Portal/focus handling | Giữ và browser QA | SOURCE, QA cần chạy |
| Listing filters | Có | Giữ và test query/filter | SOURCE |
| Cart | localStorage | Server revalidation checkout; wishlist/cart sync là nâng cấp riêng | SOURCE + GAP |
| Customer register/login | Có API, bcrypt, cookie | Harden/rate limit | SOURCE + GAP |
| Forgot password | UI | Provider/token/API | GAP |
| Profile PATCH | Có API | Ownership-safe | SOURCE; test cần chạy |
| Order history | Có API theo userId | Hiển thị trạng thái trong profile/history | SOURCE |
| Confirm received | Chưa có API | DELIVERED → COMPLETED | GAP |
| Order status Admin | UI/API cho SHIPPING/DELIVERED | Chỉ hai action Admin | SOURCE một phần; transition/audit actor còn thiếu |
| Backend tự PACKING | Chưa thấy transition trong code | PENDING → PACKING tự động | GAP |
| Shipping 999K/30K | Hiện có trong client/API | Giữ mức nhưng vùng nội thành cấu hình | SOURCE một phần; zone logic sai đơn giản hóa |
| Bank QR | Có UI, bank data hard-code | Manual reconcile, config an toàn | SOURCE demo + GAP |
| COD paid confirmation | Chưa có reconciliation flow | Xác nhận thu tiền thủ công | GAP |
| Pre-order campaign/reservation | Có model và flow checkout | State machine, policy, fulfilment | SOURCE nền + GAP |
| FIFO | Có `consumeFifo`, lots, allocations | Khóa concurrent và test | SOURCE nền + GAP quan trọng |
| PO receiving | Có endpoint nhận hàng | Idempotency, status guard, audit | SOURCE nền + GAP |
| Return/cancel/refund | Chưa có model/API đủ | Quy trình duyệt, kho, payment | GAP |
| Suppliers | Có model/API/UI | Hoàn thiện permission/validation | SOURCE nền + GAP |
| Support | Có Admin model/UI/API cơ bản; Customer form chưa nối | Customer ticket + message thread | SOURCE một phần + GAP |
| Reviews | Có model/Admin create/moderation | Verified purchase và Customer submission | SOURCE một phần + GAP |
| RBAC | Có models và UI quản lý role | Enforce granular mọi API | SOURCE nền + GAP P0 |
| Settings shipping/payment | SiteSetting model; UI read-only | CRUD settings và zones | GAP |
| Audit log | Model và một số API ghi log | Bao phủ mọi thao tác nhạy cảm | SOURCE một phần + GAP |
| Finance | Có công thức cơ bản | Revenue/payment/refund/COGS chuẩn | SOURCE nền + GAP |
| Build/typecheck | Chưa xác nhận trong archive | PASS cả hai apps | NOT TESTED |
| Prisma/live DB | Chưa xác nhận | Validate/migrate/test | NOT TESTED |
| E2E/concurrency | Chưa xác nhận | PASS | NOT TESTED |
| Production deployment | Domain chỉ là kế hoạch | DNS/TLS/backup/monitoring | NOT TESTED |

## 44. Ưu tiên hoàn thiện

### P0 — An toàn dữ liệu, tiền và quyền

1. Thay fallback AUTH_SECRET; bắt buộc fail closed nếu thiếu secret.
2. Hoàn thiện RBAC server-side từng action.
3. Checkout: server-generated order code, idempotency, transaction và error codes.
4. FIFO: locking/conditional update, test concurrent, đảm bảo không oversell.
5. Shipping zone allowlist theo tỉnh/xã được xác nhận; bỏ suy luận qua tên HCMC.
6. Payment reconciliation thủ công cho QR và xác nhận COD; không tự PAID.
7. Chuẩn hóa order status transitions, PACKING tự động, customer confirm received.
8. Backup và migration có version; kiểm tra destructive changes.
9. Đưa thông tin bank ra khỏi source code và xác nhận trước production.

### P1 — Hoàn thiện hoạt động cửa hàng

1. CancellationRequest/ReturnRequest/Refund workflow.
2. Pre-order status enum, cancel/release quota, hàng về và fulfilment.
3. PO receive idempotency và quyền kho.
4. Review verified purchase.
5. Customer support ticket API và message thread.
6. Settings UI/API cho shipping/payment/zone.
7. Audit coverage đầy đủ.
8. Finance logic và COGS incomplete flag.

### P2 — Hoàn thiện trải nghiệm và mở rộng

1. Đồng bộ cart/wishlist đa thiết bị nếu được duyệt.
2. Password reset email/SMS.
3. Pagination, query optimization và caching catalog.
4. Carrier integration và tracking nếu cửa hàng yêu cầu sau này.
5. Payment provider/webhook tự động khi chọn nhà cung cấp.
6. Monitoring, accessibility, performance và production runbook.

## 45. Test cases và tiêu chí nghiệm thu

Tất cả test phải gắn môi trường, thời gian chạy, log/evidence và commit. Trạng thái chỉ được ghi `PASS`, `FAIL` hoặc `NOT TESTED`.

### 45.1. Customer/Auth

| ID | Test | Expected |
|---|---|---|
| AUTH-01 | Đăng ký hợp lệ đủ các trường | Tạo User/Customer, password hash, cookie session |
| AUTH-02 | Email trùng | HTTP 409; không tạo User thứ hai |
| AUTH-03 | Username trùng | HTTP 409 |
| AUTH-04 | Password < 8 ký tự | Validation error |
| AUTH-05 | Gửi role=ADMIN khi đăng ký | Bị bỏ qua/từ chối; User vẫn CUSTOMER |
| AUTH-06 | Login sai | 401, không tiết lộ account existence |
| AUTH-07 | Logout | Cookie hết hiệu lực ở trình duyệt; session không được tiếp tục dùng |
| AUTH-08 | User bị deactivate | Session/API từ chối |
| AUTH-09 | Thiếu AUTH_SECRET ở production | App/API fail closed |
| AUTH-10 | Gọi profile của user khác | Không được truy cập |

### 45.2. Catalog/UI

| ID | Test | Expected |
|---|---|---|
| CAT-01 | So sánh hai catalog | 56 records, SKU sets khớp |
| CAT-02 | Seed lại | Không tạo trùng SKU, không ghi đè product hiện có |
| CAT-03 | Chọn brand homepage | `/products?brand=...`, filter tương ứng |
| CAT-04 | Clear filters | Query/UI đồng bộ |
| CAT-05 | Quick View keyboard | Escape đóng; focus trả về trigger; Tab không thoát dialog |
| CAT-06 | PRE_ORDER không campaign | Không thể add/checkout |
| CAT-07 | OUT_OF_STOCK | CTA mua bị disable |
| CAT-08 | Không có ảnh thật | Hiển thị placeholder, không tạo URL giả |

### 45.3. Checkout/Orders

| ID | Test | Expected |
|---|---|---|
| ORDER-01 | Checkout hàng sẵn đủ tồn và có FIFO lots | Order, items, allocation, movement và snapshot COGS được ghi |
| ORDER-02 | Checkout vượt stock | Transaction rollback; không có đơn/movement dở dang |
| ORDER-03 | Client sửa giá/total/shipping | Backend bỏ qua; dùng DB/policy |
| ORDER-04 | Gửi hai lần cùng idempotency key | Chỉ một order |
| ORDER-05 | Customer GET lịch sử | Chỉ order `userId` của session |
| ORDER-06 | Gửi status bất hợp lệ từ Admin | 400/422 |
| ORDER-07 | Admin cập nhật SHIPPING | Status history + audit actor được ghi |
| ORDER-08 | Admin cập nhật DELIVERED | Status history + audit actor được ghi |
| ORDER-09 | Admin cố đổi COMPLETED/PACKING qua status endpoint | Bị từ chối |
| ORDER-10 | Customer confirm order DELIVERED của mình | COMPLETED |
| ORDER-11 | Customer confirm đơn user khác | 403/404 |
| ORDER-12 | PENDING order đủ điều kiện | Backend tự chuyển PACKING theo rule |

### 45.4. Shipping

| ID | Test | Expected |
|---|---|---|
| SHIP-01 | Địa chỉ thuộc zone nội thành cấu hình | 0 VND |
| SHIP-02 | Ngoài zone, subtotal = 999.000 | 0 VND |
| SHIP-03 | Ngoài zone, subtotal < 999.000 | 30.000 VND |
| SHIP-04 | Ngoài zone, subtotal > 999.000 | 0 VND |
| SHIP-05 | Tỉnh/thành có tên HCMC nhưng ward không nằm zone | Không tự miễn phí |
| SHIP-06 | Đổi settings sau khi đã tạo đơn | Order cũ giữ snapshot phí cũ |

### 45.5. Payment

| ID | Test | Expected |
|---|---|---|
| PAY-01 | Tạo COD order | paymentStatus PENDING |
| PAY-02 | Khách bấm “Đã chuyển” | Vẫn PENDING, chỉ tạo thông báo/chờ đối soát |
| PAY-03 | Admin reconcile đúng amount/reference | PAID và lưu actor/time |
| PAY-04 | Admin reconcile sai amount | Không mark PAID |
| PAY-05 | User không permission reconcile | 403 |
| PAY-06 | COD staff xác nhận đã thu | Payment PAID có audit |
| PAY-07 | Double-submit reconcile | Không ghi nhận hai lần |

### 45.6. Pre-order

| ID | Test | Expected |
|---|---|---|
| PRE-01 | Đặt campaign OPEN hợp lệ | Reservation và reservedCount tăng đúng |
| PRE-02 | Guest checkout Pre-order | 401/redirect login |
| PRE-03 | Campaign chưa mở/đã đóng/hết quota | Từ chối |
| PRE-04 | Pre-order checkout | Không giảm Product.stock và không tạo FIFO allocation |
| PRE-05 | Hai request đặt suất cuối đồng thời | Không vượt maxReservations |
| PRE-06 | Hủy reservation đã duyệt | Quota giảm đúng một lần |
| PRE-07 | Reservation fulfill lặp | Không tạo xuất kho/giao hàng lần hai |
| PRE-08 | Đã thu cọc rồi hủy | Tạo refund/manual resolution theo policy, không tự bỏ cọc |

### 45.7. Inventory/FIFO/PO

| ID | Test | Expected |
|---|---|---|
| INV-01 | Nhập tồn đầu kỳ lần đầu | Lot quantity khớp Product.stock |
| INV-02 | Tạo lot đầu kỳ lần hai | Bị từ chối nếu đã có lot |
| INV-03 | Nhập PO một phần | Stock, lot, movement và PO PARTIALLY_RECEIVED khớp |
| INV-04 | Nhập đủ PO | PO RECEIVED |
| INV-05 | Nhận vượt phần còn lại | Bị từ chối |
| FIFO-01 | Nhiều lot có receivedAt khác nhau | Consume lot cũ trước |
| FIFO-02 | Một OrderItem cần nhiều lot | Nhiều allocation, COGS cộng đúng |
| FIFO-03 | Không đủ lot có giá vốn | Rollback toàn bộ checkout |
| FIFO-04 | Hai order đồng thời mua tồn cuối | Không âm lot/stock, không oversell |
| FIFO-05 | OrderItem thiếu cost | Finance warning incomplete |
| INV-06 | Negative adjustment không qua rule | Bị từ chối hoặc xử lý theo adjustment workflow được audit |

### 45.8. Cancellation/Return/Refund

| ID | Test | Expected |
|---|---|---|
| RET-01 | Yêu cầu hủy trước giao | Tạo request; chưa tự hủy khi chưa duyệt |
| RET-02 | Hủy đã duyệt khi hàng chưa rời kho | Giải phóng tồn/quota đúng một lần |
| RET-03 | Hủy thông thường khi SHIPPING | Bị từ chối; hướng dẫn return |
| RET-04 | Return request trước DELIVERED | Bị từ chối |
| RET-05 | Return request sau giao hợp lệ | Tạo ReturnRequest; chưa cộng stock |
| RET-06 | Nhận và kiểm hàng trả | Movement/lot phù hợp với condition |
| REF-01 | Refund một phần | Lưu amount; không mark full REFUNDED |
| REF-02 | Refund completion lặp | Idempotent |

### 45.9. RBAC/Security/Audit

| ID | Test | Expected |
|---|---|---|
| RBAC-01 | Nhân viên kho gọi refund | 403 |
| RBAC-02 | Nhân viên hỗ trợ sửa stock | 403 |
| RBAC-03 | Nhân viên bán hàng sửa role | 403 nếu không có permission |
| RBAC-04 | Ẩn menu nhưng gọi API trực tiếp | API vẫn kiểm tra permission server-side |
| RBAC-05 | Xóa/gỡ owner cuối cùng | Bị chặn |
| SEC-01 | CORS origin không hợp lệ | Không được phép credentialed access |
| SEC-02 | CSRF/origin sai cho mutation | Bị từ chối |
| SEC-03 | Brute force login | Rate limit |
| AUD-01 | Sửa giá sản phẩm | Audit record |
| AUD-02 | Nhập/xuất kho | Audit record |
| AUD-03 | Đổi status đơn | Audit actor/time |
| AUD-04 | Payment/refund | Audit đầy đủ |
| AUD-05 | Thay role/settings | Audit record |

### 45.10. Technical/Deployment

- `npm run verify:source`.
- `npm run typecheck:customer`.
- `npm run typecheck:admin`.
- `npm run build:customer`.
- `npm run build:admin`.
- `npx prisma validate`.
- `npx prisma generate`.
- Migration test trên database staging có snapshot.
- API integration tests với PostgreSQL thật.
- Browser E2E cho Customer/Admin.
- Concurrency tests checkout/FIFO/Pre-order/PO/refund.
- Responsive QA tại các viewport đã liệt kê.
- Keyboard/focus/reduced-motion/accessibility.
- Backup/restore drill.
- HTTPS/CORS/cookie/domain smoke test.

## 46. Điều kiện nghiệm thu production

Chỉ đánh dấu production-ready nếu:

1. Cả hai app typecheck và production build PASS.
2. Prisma schema validate, migration chạy được trên staging.
3. Database backup/restore được thực hành.
4. P0 security/RBAC pass.
5. Checkout, stock, FIFO và Pre-order concurrency pass.
6. Shipping zone policy được cửa hàng xác nhận và cấu hình.
7. Payment QR/COD reconcile có kiểm soát.
8. Cancellation/return/refund có transaction, audit và test.
9. Không có lỗi ownership/IDOR.
10. Responsive và accessibility QA được thực hiện trên trình duyệt thật.
11. Domain, TLS, CORS, cookie, secret, monitoring và backup cấu hình.
12. Mọi tích hợp chưa có provider được ghi rõ `NOT INTEGRATED`, không trình bày giả như đã hoạt động.
13. Chính sách bảo hành, vận chuyển, đổi trả, bảo mật và điều khoản được cửa hàng rà soát trước công bố.

---

# PHẦN X — TRẠNG THÁI SOURCE VÀ KẾ HOẠCH THỰC HIỆN

## 47. Kết quả kiểm tra source của archive được cung cấp

### 47.1. Đã chạy trong phiên rà soát

Lệnh:

```bash
node scripts/verify-source.mjs
```

Kết quả:

```text
Customer products: 56
Admin seed products: 56
Catalog Pre-order products: 3
Footer content pages: 8
Homepage hero copy, three-tab showcase and brand/category filters: checked
Customer/VND-only, no-coupon and footer-page scope: checked
Admin order states and Pre-order campaign workflow: checked
Static source verification: PASS
```

### 47.2. Kết quả ghi trong CHECK-REPORT của source

- Script `verify-source.mjs`: PASS tại thời điểm đóng gói.
- TypeScript/TSX syntax transpilation: 79 file, 0 syntax diagnostics theo báo cáo.
- JSON catalog parse thành công và hash khớp.
- CSS brace balance và package JSON parse được theo CHECK-REPORT.

### 47.3. Chưa xác nhận trong môi trường archive

- Không có `node_modules` trong archive.
- Không có PostgreSQL đang chạy trong môi trường đóng gói.
- Chưa chạy full npm install trong lần kiểm tra archive.
- Chưa xác nhận `typecheck` và Next production build cho hai app.
- Chưa xác nhận `prisma validate/generate` với dependencies cài đầy đủ và DB thật trong lần kiểm tra archive.
- Chưa chạy browser E2E, live database integration, concurrency, security test hoặc deploy DNS/TLS.

**Kết luận:** Source là baseline triển khai/MVP có nhiều module nghiệp vụ và đã qua kiểm tra tĩnh. Không được mô tả là production-ready.

## 48. Các điểm phát hiện cần ưu tiên sửa

| ID | Phát hiện trong code/source | Ảnh hưởng | Mức |
|---|---|---|---|
| GAP-01 | Fallback AUTH_SECRET không an toàn | Có thể ký session bằng secret mặc định | P0 |
| GAP-02 | RBAC dynamic chưa enforce toàn API | Nhân viên có session có thể truy cập action ngoài nhiệm vụ | P0 |
| GAP-03 | Shipping miễn phí dựa trên tên tỉnh HCMC | Không đúng allowlist phường/xã nội thành | P0 |
| GAP-04 | UI topbar ghi 499K, checkout/API dùng 999K | Chính sách hiển thị không nhất quán | P0 |
| GAP-05 | Bank account detail hard-code trong Checkout | Khó quản lý/tiềm ẩn lộ thông tin | P0 |
| GAP-06 | Checkout gửi order code từ client | Có nguy cơ trùng/giả mạo; thiếu idempotency | P0 |
| GAP-07 | FIFO không có row locking được chứng minh | Race condition khi nhiều checkout | P0 |
| GAP-08 | OrderStatusHistory không có actor | Không truy ra ai đổi trạng thái | P1 |
| GAP-09 | Order API chưa có confirm received | Chưa đạt COMPLETED do khách xác nhận | P1 |
| GAP-10 | Không có cancellation/return/refund models/API hoàn chỉnh | Chưa quản lý hậu mãi | P1 |
| GAP-11 | PreOrderReservation.status là String | Không có state machine chặt | P1 |
| GAP-12 | Pre-order fulfilment chưa hoàn chỉnh | Reservation chưa chuyển thành quy trình giao hàng nhất quán | P1 |
| GAP-13 | Customer support form chỉ mock success | Không tạo ticket ở DB | P1 |
| GAP-14 | Review không gắn User/Order | Không bảo đảm verified purchase | P1 |
| GAP-15 | Cart/favorites lưu localStorage | Không đồng bộ đa thiết bị | P2 |
| GAP-16 | Forgot password chỉ có UI, chưa có provider/API hoàn chỉnh | Không dùng production | P2 |
| GAP-17 | Admin Settings read-only, chưa CRUD SiteSetting | Không tự quản lý shipping zones/payment config | P1 |
| GAP-18 | Finance query còn tính trên Order status đơn giản, chưa phản ánh refund/reconciliation | Báo cáo có thể lệch | P1 |
| GAP-19 | Seed Admin có default demo credential trong code | Phải thay bằng secret; tránh production default | P0 |
| GAP-20 | Product DELETE hard delete | Có thể va chạm dữ liệu lịch sử/liên kết | P1 |
| GAP-21 | Inventory POST âm chưa phân bổ FIFO như sales issue | Lệch stock lots và accounting | P1 |
| GAP-22 | Purchase order receiving thiếu idempotency/status guard rõ ràng | Có nguy cơ thao tác lặp/race | P1 |
| GAP-23 | `Customer.totalSpent` tăng ngay khi tạo đơn bằng total | Có thể tính cả đơn BANK chưa thanh toán/hủy | P1 |
| GAP-24 | Customer API order POST gom lỗi thành 400 | Khó phân biệt validation, conflict và server failure | P2 |
| GAP-25 | Chưa có versioned migration history trong archive | Khó quản lý production schema changes | P0 |

## 49. Kế hoạch triển khai theo giai đoạn

### Phase 0 — Baseline và bảo toàn dữ liệu

- Chốt commit/source nền.
- Backup DB nếu tồn tại.
- Kiểm tra 2 catalog, SKU, schema và seed.
- Review mọi env/example, loại bỏ secrets/defaults production.
- Lập migration plan additive.

### Phase 1 — Auth, RBAC và API foundation

- Harden AUTH_SECRET, cookie, CORS/CSRF, rate limit.
- Chuẩn hóa error envelope, requestId, pagination.
- Enforce permission từng route/action.
- Xây test ownership và IDOR.

### Phase 2 — Checkout, order lifecycle, shipping và payment

- Server-side order code và idempotency.
- Revalidate giá/SKU/stock/campaign.
- Shipping configuration theo ward/zone.
- PENDING → PACKING tự động.
- Admin SHIPPING/DELIVERED; Customer confirm received.
- Payment reconciliation thủ công cho QR/COD.

### Phase 3 — Inventory, FIFO, supplier và PO

- Lock concurrency FIFO.
- Opening stock lots và unit cost chính xác.
- Movement type/actor/reference.
- PO receiving idempotency và status guard.
- Reconcile Product.stock và sum lot balances.

### Phase 4 — Pre-order

- Enum reservation status.
- Policy deposit và cancel.
- Reservation quota atomic.
- Campaign ARRIVED và fulfilment.
- Đối chiếu payment và FIFO sau khi hàng về.

### Phase 5 — Hậu mãi, support, review và finance

- Cancellation/return/refund flow.
- Verified-purchase review.
- Customer support API và conversation.
- Finance report based on payments/refunds/COGS.
- Audit coverage.

### Phase 6 — Quality, deployment và handover

- Full typecheck/build.
- Prisma validate/migration trên staging.
- E2E và concurrency suite.
- Responsive/accessibility QA.
- Backup/restore, monitoring, HTTPS/DNS.
- Runbook, README, `.env.example`, migration notes và PASS/FAIL/NOT TESTED report.

---

# PHẦN XI — CẤU HÌNH VÀ QUYẾT ĐỊNH CÒN CHỜ CỬA HÀNG

## 50. Thông tin cần chuẩn bị trước production

1. **Shipping zones:** danh sách tỉnh/thành và xã/phường/đặc khu cụ thể được tính là nội thành miễn phí.
2. **Bank receiving settings:** ngân hàng, chủ tài khoản, số tài khoản, cấu hình QR và nội dung chuyển khoản. Cấu hình trực tiếp trong môi trường bảo mật, không gửi password/OTP.
3. **Pre-order deposit policy:** có bắt buộc cọc hay không, tỷ lệ theo campaign, deadline, quy tắc hủy và hoàn cọc.
4. **Return/refund policy:** thời hạn, điều kiện, phí vận chuyển chiều về, trường hợp hoàn toàn phần/một phần, thời gian hoàn.
5. **COD collection process:** ai xác nhận đã thu tiền, thời điểm và bằng chứng/đối soát.
6. **Staff roster:** danh sách nhân viên, role và permission thực tế.
7. **Opening inventory:** số lượng và giá vốn thật theo từng SKU/lô.
8. **Email/SMS provider:** nếu cần gửi email xác nhận, reset password hoặc thông báo đơn.
9. **Carrier provider:** nếu cần tạo vận đơn/tracking tự động.
10. **Payment provider/bank webhook:** nếu muốn tự động đối soát sau giai đoạn thủ công.
11. **Store contact details:** hotline, email, địa chỉ, social links; xác nhận dữ liệu đang hard-code trên UI.
12. **Policy page legal review:** rà soát nội dung bảo hành, đổi trả, vận chuyển, privacy và terms.

## 51. Baseline nghiệp vụ được chốt

| Hạng mục | Quyết định baseline |
|---|---|
| Source nền | `TOYVERSE-ADDRESS-SEARCH-SELECT-UPDATE.zip` |
| Kiến trúc | Customer + Admin/API riêng, PostgreSQL dùng chung |
| Database | PostgreSQL 16 |
| ORM | Prisma 6 |
| Catalog | Giữ nguyên dữ liệu 56 sản phẩm, SKU hiện có |
| Tiền tệ | VND, số nguyên |
| Ngôn ngữ | Tiếng Việt |
| Customer account | Register/login/profile/history qua Backend |
| Cart/favorites | Hiện localStorage; Backend revalidate checkout |
| Quick View | Giữ |
| Checkout | COD + QR; không coupon |
| Shipping | Nội thành theo zone cấu hình: miễn phí; subtotal >= 999.000: miễn phí; còn lại 30.000 |
| Order lifecycle | PENDING → PACKING → SHIPPING → DELIVERED → COMPLETED |
| Admin status actions | Chỉ SHIPPING và DELIVERED |
| Customer status action | DELIVERED → COMPLETED bằng xác nhận đã nhận |
| Payment QR | Đối soát Admin thủ công ở giai đoạn đầu |
| COD | Chỉ ghi PAID sau khi xác nhận đã thu |
| Pre-order | Đăng nhập, reservation riêng, không trừ stock/FIFO lúc đặt |
| FIFO | Lô `receivedAt` cũ nhất được xuất trước |
| Supplier/PO | Giữ và hoàn thiện |
| Cancellation | Gửi yêu cầu trước khi giao, duyệt theo quy trình |
| Return/refund | Admin xét duyệt, chỉ hoàn kho sau khi nhận và kiểm tra hàng |
| RBAC | Owner, Admin, Sales, Warehouse, Support; permission theo action |
| Voucher/coupon | Không thuộc phạm vi UI/API hiện hành; giữ model cũ nếu cần bảo toàn DB |
| Tracking page | Không có; trạng thái xem trong lịch sử mua hàng |
| Production domain | `toyverse.vn`, `admin.toyverse.vn` |
| Acceptance | PASS / FAIL / NOT TESTED, kèm bằng chứng |

---

## 52. Definition of Done

Một tính năng chỉ được xem là hoàn tất khi:

1. Có code backend xử lý đúng nghiệp vụ.
2. Có validation server-side.
3. Có authorization/ownership phù hợp.
4. Có database constraints/transaction nếu thay đổi dữ liệu.
5. Có audit log đối với thao tác quan trọng.
6. Có UI trạng thái loading/success/error phù hợp.
7. Có test case và kết quả thực thi.
8. Có tài liệu API hoặc cập nhật README/spec.
9. Không làm hỏng dữ liệu hoặc chức năng đã có.
10. Đã kiểm tra với dữ liệu thật trên môi trường staging khi nghiệp vụ liên quan PostgreSQL.

**Không được đánh dấu PASS** nếu chỉ mới tạo model, route, UI hoặc chạy kiểm tra cú pháp.

---

## 53. Kết luận

TOYVERSE hiện có nền tảng full-stack gồm Customer Storefront, Admin Portal kiêm Backend API, PostgreSQL và Prisma. Archive đã có catalog sản phẩm, giao diện mua sắm, đăng ký/đăng nhập, lịch sử đơn theo tài khoản, checkout COD/QR demo, quản lý đơn hàng, quản lý kho/FIFO cơ bản, nhà cung cấp, PO, Pre-order, tài chính, hỗ trợ, review và khung RBAC.

Tuy nhiên, source hiện vẫn là baseline đang phát triển. Các khoảng trống quan trọng trước production gồm granular RBAC, concurrency FIFO, shipping zones chính xác, payment reconciliation, order lifecycle hoàn chỉnh, cancellation/return/refund, Pre-order fulfilment, Customer support/review APIs, migration history và kiểm thử end-to-end.

Tài liệu này là baseline chính thức để triển khai tiếp. Mọi thay đổi lớn về nghiệp vụ, schema, API hoặc UI phải cập nhật tài liệu theo phiên bản, chỉ rõ tác động và bổ sung test tương ứng.

---

**Hết tài liệu — TOYVERSE Project Specification v2.0**
