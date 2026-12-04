# Triển khai TOYVERSE trên Vercel (Hai Project từ một Monorepo)

Tài liệu này mô tả cấu hình triển khai cho hai ứng dụng Next.js 16 trong monorepo TOYVERSE:

- **Project 1 — `@toyverse/admin`** (Admin Portal & Backend API): Root Directory `apps/admin`
- **Project 2 — `@toyverse/customer`** (Customer Storefront): Root Directory `apps/customer`

Cả hai dùng chung `@toyverse/contracts` và chạy tại region `sin1` (Singapore) để giảm độ trễ từ Việt Nam.

## 1. Chuẩn bị cơ sở dữ liệu Cloud PostgreSQL

Vercel Serverless Functions không thể truy cập PostgreSQL nội bộ tại `127.0.0.1:5433`. Cần cấp một PostgreSQL trên cloud (Neon, Supabase hoặc Vercel Marketplace Postgres) đặt tại region Singapore (`ap-southeast-1`) để gần `sin1`.

Áp dụng migration và kiểm tra schema trước khi mở lưu lượng truy cập (không sửa các migration cũ trong `apps/admin/prisma/migrations/`):

```powershell
$env:DATABASE_URL="postgresql://<user>:<password>@<cloud-host>/<db>?sslmode=require"
npx prisma migrate deploy --schema apps/admin/prisma/schema.prisma
```

Nếu cần nạp dữ liệu từ bản PostgreSQL cục bộ lên cloud, chỉ dùng công cụ `pg_dump` / `pg_restore` chuẩn hoặc đồng bộ danh mục bằng `npm.cmd run db:sync-catalog` sau khi migration hoàn tất. Không nạp các dữ liệu kiểm thử (`SAMPLE-*`, đơn test) vào môi trường vận hành thực.

## 2. Cấu hình hai Project trên Vercel

Tạo hai project riêng trỏ về cùng một kho Git:

| Project | Root Directory | Cấu hình Vercel | Framework | Region |
| --- | --- | --- | --- | --- |
| `toyverse-admin` | `apps/admin` | `apps/admin/vercel.json` | Next.js | `sin1` |
| `toyverse-customer` | `apps/customer` | `apps/customer/vercel.json` | Next.js | `sin1` |

Cả hai tệp `vercel.json` đều chạy `cd ../.. && npm ci` ở bước cài đặt và build `@toyverse/contracts` trước khi build app đích. Riêng `@toyverse/admin` chạy `prisma generate && next build` để sinh Prisma Client trong môi trường build sạch.

## 3. Danh sách biến môi trường bắt buộc

### Project 1: `@toyverse/admin` (`apps/admin`)

| Biến môi trường | Loại | Mục đích |
| --- | --- | --- |
| `DATABASE_URL` | Secret | Chuỗi kết nối Cloud PostgreSQL (có `?sslmode=require`, ưu tiên connection pooler). |
| `AUTH_SECRET` | Secret | Chuỗi ngẫu nhiên tối thiểu 32 byte dùng cho bảo mật ứng dụng. |
| `ADMIN_PUBLIC_URL` | Config | URL production của Admin (ví dụ `https://toyverse-admin.vercel.app`, không có `/` cuối). Dùng để tạo liên kết kích hoạt tài khoản `/activate`. |
| `CUSTOMER_ORIGIN` | Config | Danh sách origin được phép gọi `/api/store/*` có cookie, phân tách bằng dấu phẩy, không có `/` cuối (ví dụ `https://toyverse-store.vercel.app`). |
| `TOYVERSE_TRANSFER_BANK_ID` | Config | Mã BIN ngân hàng VietQR (ví dụ `970415` cho VietinBank). |
| `TOYVERSE_TRANSFER_ACCOUNT_NO` | Config | Số tài khoản nhận chuyển khoản cố định của cửa hàng. |
| `TOYVERSE_TRANSFER_ACCOUNT_NAME` | Config | Tên chủ tài khoản nhận chuyển khoản in hoa không dấu. |
| `PG_POOL_MAX` | Config (tùy chọn) | Số kết nối tối đa mỗi instance serverless (mặc định `5` trên Vercel). |
| `UPSTASH_REDIS_REST_URL` | Secret (khuyến nghị) | Endpoint Upstash Redis REST để đồng bộ rate limit giữa nhiều serverless instance. |
| `UPSTASH_REDIS_REST_TOKEN` | Secret (khuyến nghị) | Token xác thực Upstash Redis REST. Nếu để trống, hệ thống tự dự phòng bằng bộ nhớ nội bộ từng instance. |
| `ADMIN_EMAIL` | Config (chỉ lần đầu) | Email Owner bootstrap; chỉ có hiệu lực khi bảng `User` hoàn toàn trống. Xóa sau khi khởi tạo xong. |
| `ADMIN_PASSWORD` | Secret (chỉ lần đầu) | Mật khẩu Owner bootstrap (tối thiểu 8 ký tự); chỉ có hiệu lực khi bảng `User` trống. Xóa ngay sau lần đăng nhập đầu tiên. |

### Project 2: `@toyverse/customer` (`apps/customer`)

| Biến môi trường | Loại | Mục đích |
| --- | --- | --- |
| `NEXT_PUBLIC_TOYVERSE_API_URL` | Config | URL production của `@toyverse/admin` (ví dụ `https://toyverse-admin.vercel.app`, không có `/` cuối). |

> Lưu ý thứ tự triển khai: deploy `@toyverse/admin` trước để lấy URL production, cấu hình `NEXT_PUBLIC_TOYVERSE_API_URL` cho `@toyverse/customer` rồi deploy `@toyverse/customer`, sau đó cập nhật `CUSTOMER_ORIGIN` của `@toyverse/admin` khớp đúng URL của `@toyverse/customer` và redeploy `@toyverse/admin`.

## 4. Cơ chế CORS, Cookie và Tài sản tĩnh trên Vercel

- **CORS**: Chỉ các route `/api/store/*` phát `Access-Control-Allow-Origin` theo danh sách khớp chính xác trong `CUSTOMER_ORIGIN` kèm `Access-Control-Allow-Credentials: true` (không dùng `*`). Toàn bộ `/api/admin/*` và `/api/auth/*` dùng `jsonNoCors`, chỉ cho phép same-origin.
- **Cookie phiên**:
  - `toyverse_admin_session` luôn dùng `HttpOnly; SameSite=Lax; Secure` (same-origin với Admin).
  - `toyverse_customer_session` tự động chuyển sang `HttpOnly; SameSite=None; Secure` khi chạy HTTPS cross-site giữa hai miền `*.vercel.app` (hoặc hai miền khác eTLD+1), và giữ `SameSite=Lax` khi chạy `http://localhost:3000`.
- **Ảnh sản phẩm & thương hiệu**: `apps/customer/next.config.ts` khai báo `outputFileTracingIncludes` để đóng gói `public/toy_images`, `public/brand` và `public/Type_of_toys` (~8,3 MB) vào route `/local-media/[...segments]` với header `s-maxage=86400` cho Vercel CDN.
- **Xuất Excel trên serverless**: Owner tải trực tiếp bản snapshot 21 sheet qua `GET /api/admin/export-xlsx` (tạo buffer OOXML trong bộ nhớ, không ghi đĩa cục bộ, không xuất mật khẩu/hash/token, có ghi `AuditLog`). Lệnh CLI `npm run db:export-xlsx` vẫn giữ nguyên cho môi trường PostgreSQL cục bộ `127.0.0.1:5433`.

## 5. Quy trình Deploy qua Vercel CLI

Sau khi đăng nhập tài khoản Vercel (`vercel login`), triển khai hai project độc lập:

```powershell
# 1. Admin Portal & Backend API
cd apps/admin
vercel link
vercel env add DATABASE_URL production
vercel env add AUTH_SECRET production
vercel env add ADMIN_PUBLIC_URL production
vercel env add CUSTOMER_ORIGIN production
vercel env add TOYVERSE_TRANSFER_BANK_ID production
vercel env add TOYVERSE_TRANSFER_ACCOUNT_NO production
vercel env add TOYVERSE_TRANSFER_ACCOUNT_NAME production
vercel deploy --prod

# 2. Customer Storefront
cd ../customer
vercel link
vercel env add NEXT_PUBLIC_TOYVERSE_API_URL production
vercel deploy --prod
```

## 6. Kiểm tra sau triển khai (Smoke Test)

1. `GET <ADMIN_URL>/api/health` trả `200` với `{"status":"ok","service":"toyverse-admin-api","database":"connected"}`.
2. `GET <ADMIN_URL>/api/store/products` kèm header `Origin: <CUSTOMER_URL>` trả `200` và `Access-Control-Allow-Origin: <CUSTOMER_URL>` + `Access-Control-Allow-Credentials: true`.
3. `GET <ADMIN_URL>/api/admin/export-xlsx` khi chưa đăng nhập trả `401` và không có header `Access-Control-Allow-Origin`; khi đăng nhập Owner trả tệp `.xlsx` 21 sheet.
4. Trên `<CUSTOMER_URL>`: mở trang chủ, `/products`, `/cart`, `/checkout`, `/login`, kiểm tra ảnh `/local-media/...` nạp `200`, kiểm tra `/reviews` trả `404`.
5. Kiểm tra phí giao hàng: đơn dưới `999.000₫` tính phí `30.000₫`, đơn từ `999.000₫` miễn phí vận chuyển.
6. Kiểm tra đăng nhập Customer cross-site (`toyverse_customer_session` đính kèm thành công trên `/api/store/auth/me`), đặt đơn COD và đơn BANK (hiển thị đúng QR VietinBank `970415`), kiểm tra trạng thái đơn và thanh toán tách biệt.
7. Trước khi vận hành thực tế: cấu hình Upstash Redis REST cho rate limit, rà soát 28 tài khoản khách lịch sử đang ở trạng thái `passwordSetupRequired: true` để phát hành liên kết kích hoạt một lần qua Admin, và dọn sạch các bản ghi kiểm thử (`SAMPLE-*`).
