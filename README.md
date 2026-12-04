# TOYVERSE

TOYVERSE là nền tảng thương mại điện tử chuyên biệt cho đồ chơi, figure và mô hình sưu tầm, xây dựng theo kiến trúc monorepo TypeScript/Next.js gồm ba workspace (`@toyverse/customer`, `@toyverse/admin`, `@toyverse/contracts`) vận hành trên PostgreSQL (`127.0.0.1:5433/toyverse`). Hệ thống đồng vị Backend API trong `@toyverse/admin` để khóa chặt ranh giới truy cập, thực thi kế toán tồn kho nhập trước – xuất trước (FIFO) mức cô lập `Serializable` kèm khóa dòng `FOR UPDATE`, và tách biệt hoàn toàn vòng đời đơn hàng khỏi quy trình đối soát thanh toán thủ công COD/VietQR.

## 1. Tổng quan & Thông số Hệ thống

| Hạng mục | Thông số xác thực (Mốc `2026-12-04`, `Asia/Ho_Chi_Minh`) |
| --- | --- |
| Ứng dụng & cổng local | `@toyverse/customer` (`http://localhost:3000`) · `@toyverse/admin` & Backend API (`http://localhost:3001`) · PostgreSQL (`127.0.0.1:5433/toyverse`) |
| Quy mô mã nguồn | `3` workspaces · `25` Prisma models · `10` Prisma enums · `35` API routes · `19` trang Admin · `11` trang Customer · `30` UI components · `30` quyền RBAC |
| Tiền tệ & phí giao hàng | VND · Phí chuẩn `30.000₫` · Miễn phí từ `subtotal >= 999.000₫` |
| Chuỗi vận hành thực tế | `211,2` ngày liên tục (`2026-05-06` → `2026-12-03`, `8` tháng) · `62` đơn hàng (`126.771.700₫` tiền hàng + `450.000₫` phí ship = `127.221.700₫` GMV, `0` lỗi phí ship) |
| Danh mục & kế toán FIFO | `56` sản phẩm (`11` SP giảm giá hợp lệ `oldPrice > price`, tồn `938`, đã bán `160`) · `82/82` lô `StockLot` xác nhận thật (`0` `SAMPLE-`, `32` mức giá vốn `57,92%–65,55%`, trung bình `61,16%`) · `118` `FifoAllocation` · `202` `InventoryMovement` |
| Tài khoản, hậu mãi & Excel | `33` tài khoản (`1` Owner, `1` Sales, `31` Customer) · `62` `Payment` · `53` `Reconciliation` · `2` `CancelRequest` · `2` `ReturnRequest` (`2` dòng, `1` `Refund`) · `6` `SupportTicket` · `89` `AuditLog` · Workbook `21` sheet khớp `16/16` bảng vận hành |

---

## 2. Kiến trúc Monorepo & Đồ thị Phụ thuộc

### 2.1 Cấu trúc thư mục & ranh giới tài nguyên

| Đường dẫn | Vai trò |
| --- | --- |
| `apps/customer` (`@toyverse/customer`) | Next.js Customer Storefront (`http://localhost:3000`): `11` trang, `23` component, `3` thư viện khách (`store-api.ts`, `checkout-quote.ts`, `catalog.ts`). Không kết nối trực tiếp cơ sở dữ liệu. |
| `apps/admin` (`@toyverse/admin`) | Next.js Admin Portal & Backend API (`http://localhost:3001`): `19` trang quản trị, `7` component, `35` tuyến API (`18` `/api/admin/*`, `4` `/api/auth/*`, `12` `/api/store/*`, `1` `/api/health`) và `7` thư viện lõi (`auth.ts`, `cors.ts`, `rate-limit.ts`, `dashboard-data.ts`, `transfer-payment.ts`, `password-setup.ts`, `prisma.ts`). |
| `packages/contracts` (`@toyverse/contracts`) | Hợp đồng kiểu dữ liệu dùng chung duy nhất ([index.ts](packages/contracts/src/index.ts)): `Product`, `ProductMedia`, `Brand`, `OrderStatus`, `PaymentMethod`, `PaymentStatus`, `CheckoutQuote` và `30` khóa `AdminPermission`. |
| `apps/admin/prisma` | Lược đồ `25` model & `10` enum ([schema.prisma](apps/admin/prisma/schema.prisma)), `9` migration gốc (không sửa đổi) và script đồng bộ/xuất Excel. |
| `src/data/data.json` | Nguồn catalog mô tả & giá gốc **chỉ đọc, giữ cục bộ** (đã loại trừ trong `.gitignore`, không đưa lên GitHub). |
| `public/` | Logo, ảnh và tài nguyên tĩnh. |
| `exports/postgresql/` | Thư mục lưu workbook `.xlsx` xuất từ PostgreSQL (đã đưa vào `.gitignore`). |

### 2.2 Sơ đồ kiến trúc & ranh giới kết nối

```mermaid
flowchart LR
  subgraph Client["Trình duyệt người dùng"]
    CUI["Khách mua hàng\n(Desktop & 390px)"]
    AUI["Nhân sự vận hành\nOwner / Sales / Custom Role"]
  end

  subgraph CustomerApp["@toyverse/customer — :3000"]
    CPages["11 Next.js Pages\nHome, /products, /cart,\n/checkout, /account/*"]
    CStores["Client Stores\nCartStore (session-scoped)\nWishlistStore · Auth"]
    CClient["Store API Client\nstore-api.ts · checkout-quote.ts"]
  end

  subgraph Contracts["@toyverse/contracts"]
    Types["Shared Types & 30 AdminPermissions\nProduct · Order · Quote · Payment"]
  end

  subgraph AdminApp["@toyverse/admin + Backend API — :3001"]
    APages["19 Admin Pages\nAdminSessionProvider\nOwner / Sales / Dynamic Menu"]
    StoreAPI["12 /api/store/* Routes\njsonWithCors (CUSTOMER_ORIGIN)\n+ Rate Limiter"]
    AdminAPI["18 /api/admin/* + 4 /api/auth/*\njsonNoCors (Same-Origin)\nRBAC + Rate Limiter"]
    CoreLib["Core Services\nauth.ts · dashboard-data.ts\ntransfer-payment.ts · prisma.ts"]
  end

  subgraph DataLayer["Tầng dữ liệu & Xuất báo cáo"]
    PG[("PostgreSQL 127.0.0.1:5433\nDB: toyverse\n25 Models · 10 Enums")]
    JSON["src/data/data.json\n(Read-Only Source)"]
    XLSX["exports/postgresql/*.xlsx\n(21 Sheets · Gitignored)"]
  end

  CUI --> CPages
  CPages --> CStores --> CClient
  CClient -->|"HTTPS/HTTP + Credentials\nOrigin: localhost:3000"| StoreAPI
  AUI --> APages
  APages -->|"Same-Origin Cookie\ntoyverse_admin_session"| AdminAPI
  Types -.-> CustomerApp
  Types -.-> AdminApp
  StoreAPI --> CoreLib
  AdminAPI --> CoreLib
  CoreLib --> PG
  JSON -.->|"db:sync-catalog\n(Read-Only)"| PG
  PG -->|"db:export-xlsx\n(21 Sheets)"| XLSX
```

---

## 3. Cài đặt, Biến môi trường & Lệnh vận hành

### 3.1 Yêu cầu môi trường

- **Node.js `>= 22.6`** (hỗ trợ `--experimental-strip-types` cho các script Prisma/Excel) và **npm `>= 10`**.
- **PostgreSQL** chạy tại `127.0.0.1:5433`, database `toyverse`. Không khởi tạo lại volume hay thay đổi thông tin kết nối đang hoạt động.
- Trên **Windows PowerShell**, dùng `npm.cmd` từ thư mục gốc repository.

### 3.2 Thiết lập local & biến môi trường

```powershell
npm.cmd install
```

Giữ nguyên toàn bộ tệp `.env` đang có trên máy. Chỉ sao chép từ `.env.example` khi thiết lập máy mới hoàn toàn:

```powershell
if (-not (Test-Path apps/admin/.env)) { Copy-Item .env.example apps/admin/.env }
```

- **`apps/admin/.env`** cần: `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_PUBLIC_URL`, `CUSTOMER_ORIGIN`, cùng bộ thông tin chuyển khoản VietQR (`TOYVERSE_TRANSFER_BANK_ID`, `TOYVERSE_TRANSFER_ACCOUNT_NO`, `TOYVERSE_TRANSFER_ACCOUNT_NAME`).
- **`apps/customer/.env.local`** cần:

```dotenv
NEXT_PUBLIC_TOYVERSE_API_URL=http://localhost:3001
```

Không commit `.env`, `.env.*`, `AUTH_SECRET`, mật khẩu, session token hay thư mục `exports/` lên Git. Nếu khởi tạo database trống trên máy mới, chạy áp dụng migration và sinh Prisma Client (không chạy lại seed cũ trên database đang vận hành):

```powershell
npm.cmd exec --workspace=@toyverse/admin -- prisma migrate deploy
npm.cmd run db:generate
```

Khởi chạy hai ứng dụng trong hai cửa sổ PowerShell riêng:

```powershell
npm.cmd run dev        # Customer Storefront tại http://localhost:3000
npm.cmd run dev:admin  # Admin Portal & Backend API tại http://localhost:3001
```

### 3.3 Bảng đầy đủ 10 script trong `package.json`

| Lệnh PowerShell (gốc repo) | Tác dụng |
| --- | --- |
| `npm.cmd run dev` | Khởi chạy `@toyverse/customer` tại `http://localhost:3000` |
| `npm.cmd run dev:admin` | Khởi chạy `@toyverse/admin` & Backend API tại `http://localhost:3001` |
| `npm.cmd run typecheck` | Kiểm tra kiểu TypeScript lần lượt cho `contracts`, `customer`, `admin` |
| `npm.cmd run build` | Build production cho `contracts`, `customer` và `admin` |
| `npm.cmd run db:validate` | Kiểm tra tính hợp lệ của `apps/admin/prisma/schema.prisma` |
| `npm.cmd run db:generate` | Sinh Prisma Client vào `apps/admin/src/generated/prisma` |
| `npm.cmd run db:sync-catalog` | Xem trước đồng bộ trường catalog từ `src/data/data.json` (thêm `-- --apply` để áp dụng) |
| `npm.cmd run db:sync-and-export` | Đồng bộ catalog rồi xuất workbook `.xlsx` mới vào `exports/postgresql/` |
| `npm.cmd run db:export-xlsx` | Xuất trực tiếp PostgreSQL hiện tại thành workbook `.xlsx` không chạy sync |
| `npm.cmd run db:seed` | Nạp dữ liệu khởi tạo cho database mới trống (không chạy trong quy trình thường ngày) |

---

## 4. Cơ chế Hoạt động & Bất biến Nghiệp vụ

### 4.1 Bất biến thương mại bắt buộc

- **Tiền tệ & phí vận chuyển:** Tiền tệ VND; phí giao hàng chuẩn **`30.000₫`**, miễn phí khi **`subtotal >= 999.000₫`**. Quy tắc này đồng bộ tuyệt đối giữa [checkout-quote.ts](apps/customer/src/lib/checkout-quote.ts), `POST /api/store/checkout/quote` và `POST /api/store/orders`.
- **Chính sách loại trừ:** Không áp cam kết đổi trả 30 ngày; không có luồng bán Pre-order; không suy diễn giá vốn từ giá bán; đã gỡ hoàn toàn `/analytics`, `/preorders` và tính năng Đánh giá sản phẩm (`/reviews` trả `HTTP 404`).
- **Khuyến mãi hợp lệ:** Chỉ giữ `oldPrice > price` cho sản phẩm đang giảm giá thật (`11/56` sản phẩm); các sản phẩm không giảm giá đặt `oldPrice = null`.
- **Chuẩn biểu mẫu & tài khoản:** Mọi luồng đăng ký, kích hoạt và đặt lại mật khẩu bắt buộc tối thiểu **`8` ký tự**; toàn bộ trường bắt buộc hiển thị dấu `*`.

### 4.2 Thuật toán đặt hàng FIFO nguyên tử & đối soát thanh toán

Tại [apps/admin/src/app/api/store/orders/route.ts](apps/admin/src/app/api/store/orders/route.ts), luồng tạo đơn thực thi theo 6 bước nguyên tử:

1. Kiểm tra `Idempotency-Key` để chống tạo đơn trùng khi thử lại mạng.
2. Mở giao dịch `prisma.$transaction(..., { isolationLevel: "Serializable" })` và đọc giá bán sản phẩm ngay bên trong transaction.
3. Sắp xếp danh sách sản phẩm theo `product.id` tăng dần trước khi khóa dòng để loại bỏ deadlock chéo.
4. Thực thi `SELECT ... FROM "StockLot" FOR UPDATE` với 4 điều kiện bắt buộc: `quantityRemaining > 0`, `costConfirmedAt IS NOT NULL`, `sourceDocumentReference IS NOT NULL` và `sourceDocumentReference NOT LIKE 'SAMPLE-%'`, sắp thứ tự `receivedAt ASC, id ASC`.
5. Ghi nhận `OrderItem`, `FifoAllocation` (giá vốn thực theo từng lô), `InventoryMovement` (`SALE`), giảm `StockLot.quantityRemaining` và `Product.stock`, tự chuyển `Product.status = 'OUT_OF_STOCK'` khi tồn về `0`.
6. Nếu tổng tồn từ các lô đạt chuẩn không đủ, transaction rollback toàn bộ (fail-closed) thay vì suy diễn giá vốn. Các tuyến nhập kho (`OPENING`, `RECEIPT`) và nhận hàng hoàn (`RETURN`) đều chặn chứng từ `SAMPLE-` và tự đồng bộ `Product.status`.

```mermaid
sequenceDiagram
  autonumber
  actor Guest as Khách hàng (:3000)
  participant Cart as CartStore (Client)
  participant API as Admin Backend API (:3001)
  participant DB as PostgreSQL (toyverse)
  actor Owner as Owner (:3001)

  Guest->>Cart: Thêm/cập nhật SP (lưu theo phiên đăng nhập)
  Guest->>API: POST /api/store/checkout/quote (items)
  API->>DB: Đọc Product + StockLot đã xác nhận (costConfirmedAt != null, != SAMPLE-)
  DB-->>API: Giá bán VND & tồn khả dụng FIFO
  API-->>Guest: subtotal, shippingFee (30.000₫ / 0₫ từ 999.000₫), total

  Guest->>API: POST /api/store/orders (Idempotency-Key, items, paymentMethod)
  API->>DB: BEGIN TRANSACTION ISOLATION LEVEL SERIALIZABLE
  API->>DB: Kiểm tra Idempotency-Key & đọc giá SP hiện tại trong Tx
  API->>DB: Sắp xếp product.id ASC -> SELECT StockLot FOR UPDATE (FIFO receivedAt ASC)
  alt Đủ tồn FIFO hợp lệ
    API->>DB: Tạo Order (PENDING) + Payment (PENDING) + OrderItem + FifoAllocation
    API->>DB: Ghi InventoryMovement (SALE), giảm StockLot.quantityRemaining & Product.stock
    API->>DB: COMMIT
    alt paymentMethod == BANK
      API-->>Guest: Trả Order + VietQR (theo biến môi trường TOYVERSE_TRANSFER_* · addInfo=orderCode)
    else paymentMethod == COD
      API-->>Guest: Trả Order (chờ giao & thu hộ)
    end
  else Thiếu lô FIFO đã xác nhận
    API->>DB: ROLLBACK
    API-->>Guest: 409/422 chặn tạo đơn (không suy giá vốn, không bán âm)
  end

  Note over Guest,Owner: Trạng thái đơn hàng vận hành độc lập trạng thái thanh toán
  Owner->>API: PATCH /api/admin/orders/[id] (PACKING -> SHIPPING -> DELIVERED)
  API->>DB: Cập nhật Order.status + ghi OrderStatusHistory (không đổi Payment.status)
  Owner->>API: POST /api/admin/payments/[id]/reconcile (đối soát sao kê / biên bản COD)
  API->>DB: Tạo PaymentReconciliation + đổi Payment.status = PAID + ghi AuditLog
```

### 4.3 Tách biệt Đơn hàng – Thanh toán & Chuẩn VietQR

Vòng đời giao vận (`OrderStatus`: `7` trạng thái) độc lập hoàn toàn với vòng đời thanh toán (`PaymentStatus`: `4` trạng thái). Không có tuyến trạng thái đơn nào tự đổi `Payment.status` và ngược lại.

- **VietQR ([transfer-payment.ts](apps/admin/src/lib/transfer-payment.ts)):** Sinh mã QR động từ `img.vietqr.io` dựa trên bộ biến môi trường máy chủ (`TOYVERSE_TRANSFER_BANK_ID`, `TOYVERSE_TRANSFER_ACCOUNT_NO`, `TOYVERSE_TRANSFER_ACCOUNT_NAME`) với nội dung chuyển khoản là `orderCode` và số tiền là `order.total`. Không hardcode thông tin tài khoản ngân hàng trong mã nguồn hay tài liệu công khai.
- **Đối soát thủ công:** Khách hàng xem QR hoặc báo đã chuyển khoản không làm `Payment.status` thành `PAID`. Chỉ Owner (quyền `payments.reconcile`) ghi nhận đối soát qua `POST /api/admin/payments/[id]/reconcile` kèm nhật ký `AuditLog`.

```mermaid
flowchart TD
  subgraph OrderFlow["Vòng đời Đơn hàng (OrderStatus)"]
    O1["PENDING"] --> O2["PACKING"]
    O2 --> O3["SHIPPING"]
    O3 --> O4["DELIVERED"]
    O4 --> O5["COMPLETED"]
    O1 --> O6["CANCELLED"]
    O2 --> O6
    O3 --> O7["DELIVERY_FAILED"]
  end

  subgraph PayFlow["Vòng đời Thanh toán (PaymentStatus — Độc lập)"]
    P1["PENDING\n(COD hoặc VietQR chờ đối soát)"] -->|"Owner xác nhận nhận tiền"| P2["PAID"]
    P1 -->|"Đối soát thất bại / hủy thu"| P3["FAILED"]
    P2 -->|"Hoàn tiền sau đổi trả/hủy"| P4["REFUNDED"]
  end

  subgraph AfterSales["Hậu mãi có kiểm soát chứng từ"]
    R1["CancelRequest\n(chỉ trước SHIPPING)"]
    R2["ReturnRequest\nREQUESTED -> APPROVED -> RECEIVED\n-> INSPECTED -> REFUND_PENDING -> REFUNDED"]
    R3["StockLot mới\n(Chỉ nhập lại kho khi xác nhận\nchứng từ & giá vốn)"]
    R2 --> R3
  end

  OrderFlow -.->|"Không tự đổi trạng thái nhau"| PayFlow
  O4 -.-> R2
  O1 -.-> R1
```

### 4.4 Bảng cơ chế 8 phân hệ & tệp thực thi

| # | Phân hệ | Cơ chế thực thi chính | Tệp mã nguồn lõi |
| --- | --- | --- | --- |
| 1 | Catalog & đồng bộ `/products` | `GET /api/store/products` (`16` SP/trang, phân trang số `< 1 2 3 ... >`) và `GET /api/store/products/collections` (`11` SP giảm giá + Top `10` bán chạy); đồng bộ URL 2 chiều an toàn khi bấm Back/deep-link. | `apps/customer/src/components/catalog-explorer.tsx`, `apps/admin/src/app/api/store/products/route.ts`, `.../collections/route.ts` |
| 2 | Giỏ hàng theo phiên & Yêu thích | Lưu riêng theo phiên đăng nhập (`toyverse-cart:session:<userId>`) và khôi phục trạng thái giỏ trước đăng nhập khi đăng xuất/`401` (không hồi sinh món đã đặt); yêu thích đồng bộ theo `?skus=`. | `apps/customer/src/components/cart-store.tsx`, `wishlist-store.tsx`, `wishlist-section.tsx` |
| 3 | Báo giá & Đặt hàng FIFO | Phí ship `30.000₫` / miễn phí `>= 999.000₫`; đặt hàng `Serializable` + `FOR UPDATE` + sắp xếp `product.id` + `Idempotency-Key`. | `apps/customer/src/lib/checkout-quote.ts`, `apps/admin/src/app/api/store/checkout/quote/route.ts`, `.../store/orders/route.ts` |
| 4 | Thanh toán COD & VietQR | Tạo hướng dẫn QR từ biến môi trường `TOYVERSE_TRANSFER_*`; đối soát thủ công bởi Owner. | `apps/admin/src/lib/transfer-payment.ts`, `apps/admin/src/app/api/admin/payments/[id]/reconcile/route.ts` |
| 5 | Kho, Nhập lô & Đổi trả | Chặn chứng từ `SAMPLE-` trên nhập kho/nhận hoàn; ghi `InventoryMovement`; tự đồng bộ `Product.stock` và `Product.status`. | `apps/admin/src/app/api/admin/inventory/route.ts`, `.../opening-lots/route.ts`, `.../returns/[id]/route.ts` |
| 6 | Xác thực, RBAC & Phòng thủ API | bcrypt cost 12, session hash SHA-256, `30` quyền RBAC, lọc trường theo vai trò, `jsonNoCors`, sliding-window rate limiter. | `apps/admin/src/lib/auth.ts`, `cors.ts`, `rate-limit.ts` |
| 7 | Dashboard & Vận hành Admin | Phân tách Owner (`/`) và Sales (`/sales`); chuẩn hóa múi giờ `Asia/Ho_Chi_Minh`; trừ `Refund` hoàn tất; loại `SAMPLE_FIXTURE`; chỉ hiển thị lợi nhuận khi đủ bằng chứng FIFO. | `apps/admin/src/lib/dashboard-data.ts`, `apps/admin/src/components/admin-shell.tsx`, `overview-dashboard.tsx` |
| 8 | Đồng bộ catalog & Xuất Excel | Đọc một chiều `src/data/data.json`; xuất snapshot `.xlsx` `21` sheet không ghi đè tệp cũ, dùng `inlineStr` chống formula injection và ẩn bí mật. | `apps/admin/prisma/export-postgres-xlsx.mjs` |

---

## 5. Giao diện Customer (`3000`) & Admin (`3001`) — Desktop & `390px`

- **Hệ nhận diện thị giác:** Nền sáng ấm `#FFFDFA` / `#F3F1EC`, chữ chính Navy `#202440`, điểm nhấn Coral `#DF716A`, bổ trợ vàng `#F4D967`, bo góc nhất quán và giữ ổn định khung nhìn ngang qua `scrollbar-gutter: stable`.
- **Customer Storefront (`http://localhost:3000`):**
  - Trang chủ trình bày dải `11` sản phẩm giảm giá (`oldPrice > price`, thẻ *Xem thêm* trỏ `/products?discounted=true`), dải Top `10` sản phẩm bán chạy xếp giảm dần căn giữa đồng bộ *Thương hiệu nổi bật*, nút cuộn hai biên tự ẩn khi chạm đầu/cuối.
  - Trang `/products` phân trang số `< 1 2 3 ... >` (`16` SP/trang) với đồng bộ query 2 chiều không mất bộ lọc/số trang khi deep-link hoặc điều hướng Back.
  - Quick View đổi ảnh thumbnail trực tiếp; trang chi tiết `/products/[slug]` dùng `.product-gallery` sticky nguyên khối không đè thumbnail; nút tim yêu thích đồng bộ sang `/account/history` và `/account/profile`.
  - Thanh toán tự điền thông tin tài khoản đang đăng nhập mà không ghi đè chỉnh sửa tay; trang Hồ sơ cá nhân hiển thị đủ `7` trường dạng biểu mẫu với nút **Chỉnh sửa hồ sơ** căn giữa phía dưới.
  - Toàn bộ đoạn mô tả cấu hình/kỹ thuật nội bộ và phần Đánh giá sản phẩm đã được gỡ sạch; các mã trạng thái hủy/đổi trả/thanh toán hiển thị nhãn tiếng Việt.
- **Admin Portal (`http://localhost:3001`):**
  - Phân quyền menu động: **Owner** (`14` mục đầy đủ tài chính, đối soát, kho, nhân sự, audit), **Sales** (`5` mục tác nghiệp bán hàng, bị chặn hoàn toàn giá vốn/lợi nhuận/đối soát/nhân sự/audit cả trên UI và API), và **Custom Role** tạo từ `/roles` tự dựng menu theo mảng `permissions`.
  - `AdminSessionProvider` tại root layout triệt tiêu hiện tượng nháy thanh menu khi chuyển mục.
- **Chuẩn responsive `390px`:** Thanh tiêu đề Customer thu gọn hợp lý để tổng hàng đầu khi đăng nhập nằm dưới `350px` không tràn badge giỏ hàng; nút thẻ sản phẩm trên `/products` xếp vừa lưới 2 cột; drawer di động Admin xếp cột dọc chuẩn (`flex-direction: column`), bảng dữ liệu cuộn ngang trong khung riêng mà không gây tràn trang.

---

## 6. Bảo mật, Kiểm thử & Xuất Excel

### 6.1 Xác thực, phân quyền & phòng thủ biên mạng

- **Mật khẩu & phiên làm việc (`apps/admin/src/lib/auth.ts`):** Mật khẩu tối thiểu `8` ký tự, băm `bcryptjs` cost `12`. Token phiên và token kích hoạt/đặt lại mật khẩu nhân sự (`24` giờ, dùng một lần, tự thu hồi toàn bộ phiên cũ) sinh từ `32` byte CSPRNG và chỉ lưu giá trị băm SHA-256 trong PostgreSQL. Cookie tách hai miền: `toyverse_customer_session` (`30` ngày) và `toyverse_admin_session` (`8` giờ), thiết lập `HttpOnly; SameSite=Lax; Path=/` (tự thêm `Secure` khi `NODE_ENV=production`).
- **Tài khoản vận hành local (không lưu thông tin thật hay mật khẩu trong README/Git):**
  - Owner: cấu hình qua biến môi trường `ADMIN_EMAIL` / `ADMIN_PASSWORD` (chỉ bootstrap khi bảng `User` trống; mật khẩu tối thiểu 8 ký tự).
  - Sales fixture (môi trường test local): cấp quyền truy cập qua liên kết kích hoạt `24h` hoặc khóa/mở khóa tại `/roles`.
- **Chống rò rỉ trường nội bộ:** `GET /api/store/orders` và `POST /api/store/orders/lookup` dùng `select` tường minh để loại bỏ `costOfGoods`, `internalNote`, `idempotencyKey`, `reviewNote`; `GET /api/admin/orders` chỉ trả `costOfGoods` cho `OWNER`.
- **CORS, Rate Limiting & Security Headers:**
  - `jsonWithCors` khóa theo `CUSTOMER_ORIGIN` chỉ áp dụng cho `/api/store/*`; toàn bộ `/api/admin/*` và `/api/auth/*` dùng `jsonNoCors` (same-origin).
  - Sliding-window rate limiter ([rate-limit.ts](apps/admin/src/lib/rate-limit.ts)) bảo vệ các tuyến đăng nhập, đăng ký, kích hoạt, tra cứu đơn và gửi hỗ trợ.
  - Cả `apps/customer/next.config.ts` và `apps/admin/next.config.ts` đặt `poweredByHeader: false` cùng các header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.

### 6.2 Quy trình kiểm thử local

```powershell
npm.cmd run db:validate
npm.cmd run typecheck
npm.cmd run build
```

Sau khi chạy `dev` và `dev:admin`, kiểm tra trực tiếp:
- `GET http://localhost:3001/api/health` trả `200`.
- `GET http://localhost:3001/api/store/products/collections` trả đúng `11` SP giảm giá và `10` SP bán chạy.
- `POST http://localhost:3001/api/store/checkout/quote` trả phí `30.000₫` khi subtotal `< 999.000₫` và `0₫` khi `>= 999.000₫`.
- `GET http://localhost:3000/reviews` và `http://localhost:3001/reviews` đều trả `404`; các endpoint `/api/admin/*` trả `401` khi chưa đăng nhập và không gắn header CORS chéo nguồn.

### 6.3 Xuất dữ liệu PostgreSQL sang Excel

```powershell
npm.cmd run db:export-xlsx       # Chỉ chụp dữ liệu PostgreSQL hiện tại
npm.cmd run db:sync-and-export   # Đồng bộ catalog từ data.json rồi xuất .xlsx mới
```

Mỗi lần chạy sinh một tệp mới gắn dấu thời gian UTC tại `exports/postgresql/toyverse-postgresql-<timestamp>.xlsx` mà không ghi đè bản chụp cũ. Workbook UTF-8 gồm đúng **`21` sheet** (không có `Pre-order`, đã gỡ `Reviews`):

`Accounts`, `Products`, `PriceHistory`, `Suppliers`, `PurchaseOrders`, `PurchaseOrderItems`, `StockLots_FIFO`, `FifoAllocations`, `InventoryMovements`, `Orders`, `OrderItems`, `OrderHistory`, `Payments`, `Reconciliations`, `CancelRequests`, `ReturnRequests`, `ReturnItems`, `Refunds`, `SupportTickets`, `AuditLog`, `ExportInfo`.

Toàn bộ chuỗi ghi dạng `inlineStr` chống formula injection, cột tiền giữ nguyên số VND, và sheet `Accounts` xuất đủ `100%` tài khoản nhưng loại bỏ tuyệt đối mật khẩu rõ, `passwordHash`, session và `passwordSetupTokenHash`.

---

## 7. Hiện trạng Kiểm chứng & Lộ trình trước Production

### 7.1 Kết quả khắc phục 5 hạng mục Ưu tiên Cao (Kỳ đánh giá `2026-12-04`)

Đợt rà soát chỉ đọc ban đầu (mốc snapshot `toyverse-postgresql-2026-12-04T00-50-22-476Z.xlsx`) ghi nhận `5` nhóm rủi ro mức Cao. Toàn bộ `5/5` hạng mục đã được xử lý trong mã nguồn và xác nhận hậu kiểm (`db:validate`, `typecheck`, `build` đạt `exit 0`; snapshot mới `toyverse-postgresql-2026-12-04T02-02-57-433Z.xlsx` gồm `21` sheet sạch, khớp `16/16` bảng vận hành, `AuditLog` `89/89`, `Accounts` `33/33`):

| Mã | Rủi ro phát hiện ở kỳ đánh giá nền | Biện pháp đã triển khai | Trạng thái |
| --- | --- | --- | --- |
| `H1` | Rò rỉ `costOfGoods` và `internalNote` qua API đơn hàng & tra cứu | Dùng `select` tường minh ở `/api/store/orders*`, chỉ trả `costOfGoods` cho `OWNER`, tách ghi chú lịch sử công khai khỏi `internalNote` | Đã khắc phục |
| `H2` | Lỗi đồng bộ URL 2 chiều trên `/products` (`catalog-explorer.tsx`) | Khởi tạo state trực tiếp từ `searchParams`, reset đầy đủ khi bấm Back/vắng query, chỉ reset trang trong handler thao tác | Đã khắc phục |
| `H3` | Vỡ mobile sidebar drawer Admin ở `<= 680px` (`390px`) | Xóa xung đột `flex-direction: row` cũ trong `apps/admin/src/app/globals.css`, chuẩn hóa drawer xếp dọc `column` & logo `grid` | Đã khắc phục |
| `H4` | Tràn badge giỏ hàng và chật hàng 1 header Customer tại `390px` | Mở rộng `.header-action` linh hoạt ở `<= 420px`, thu gọn nút *Tra cứu*, khóa `overflow: hidden` cho `.customer-session` (`< 350px`) | Đã khắc phục |
| `H5` | Thiếu rate limiting & phạm vi CORS quá rộng trên Admin/Auth API | Tách `jsonNoCors` cho `/api/admin/*` & `/api/auth/*`, bổ sung `rate-limit.ts` và HTTP security headers trong `next.config.ts` | Đã khắc phục |

### 7.2 Danh mục bắt buộc trước khi triển khai Production công khai

Hệ thống hiện đạt chuẩn nghiệm thu và vận hành local. Trước khi mở bán công khai trên hạ tầng production, cần hoàn tất `5` điều kiện triển khai sau:

1. **Store dùng chung cho Rate Limiter:** Chuyển bộ đếm trong `apps/admin/src/lib/rate-limit.ts` từ `Map` in-memory sang Redis/Upstash nếu chạy nhiều instance song song.
2. **TLS/HTTPS, `Content-Security-Policy` & xoay vòng bí mật:** Kết thúc HTTPS qua reverse proxy tin cậy để bật cookie `Secure`, cấu hình `Content-Security-Policy` khớp domain thật + `img.vietqr.io`, và thay mới `AUTH_SECRET`.
3. **Chuẩn hóa dữ liệu tài khoản & nhật ký cục bộ:** Có quy trình kích hoạt hoặc tách biệt `28` tài khoản khách hàng lịch sử đang đặt `passwordSetupRequired: true` và làm sạch bản ghi ghi chú thử nghiệm cục bộ.
4. **Kiểm thử trình duyệt thật (Desktop & `390px`):** Chạy một vòng E2E trên trình duyệt thật (Playwright / Chrome DevTools) cho toàn bộ biểu mẫu, modal đổi trả/hủy đơn, drawer Admin và bảng cuộn ngang.
5. **Sao lưu tự động & kiểm soát tệp xuất:** Thiết lập lịch `pg_dump` PostgreSQL định kỳ, kiểm soát quyền truy cập các tệp Excel trong `exports/` và thay thế dần tư liệu mô tả/ảnh mang nhãn `SAMPLE_UNVERIFIED`/`UNVERIFIED`.
