# Local data operations

## Synchronize the current product catalog

`src/data/data.json` is the source for descriptive product fields and the current base VND selling price. The legacy Prisma seed is intentionally left unchanged. Use the isolated sync command to preview and then apply source-backed catalog fields:

```powershell
npm.cmd run db:sync-catalog --workspace @toyverse/admin
npm.cmd run db:sync-catalog --workspace @toyverse/admin -- --apply
```

The command refuses any database other than local `toyverse` on port `5433`. It preserves `SAMPLE_UNVERIFIED` and `UNVERIFIED`, clears stale promotion fields only when they are not a valid store-configured promotion, and synchronizes `soldCount` from completed order lines. Existing operational stock/status are not taken from JSON. New products start with zero stock and `OUT_OF_STOCK`. It does not write lots, costs, orders, payments, users, or credentials. The JSON source is read-only.

## Store-configured homepage promotions

`db:configure-homepage-discounts` configures explicit store promotions in PostgreSQL (currently 11 products) using the Product `price`, `oldPrice`, and `sale` fields. It is local-only, transactional, audited, idempotent, and does not change the source JSON, stock, FIFO lots, costs, or orders. The storefront uses the resulting `price` for cart and server-side checkout quotes. Catalog sync preserves an active promotion only while its `oldPrice` still matches the base price in the source catalog; a changed source price requires the store to review and configure the promotion again. The promotion discount is store-configured, while product identity and media remain marked sample/unverified.

```powershell
npm.cmd run db:configure-homepage-discounts --workspace @toyverse/admin
```

## Export the synchronized database to Excel

To apply the catalog sync and then export one consistent PostgreSQL snapshot to a timestamped `.xlsx` workbook, run:

```powershell
npm.cmd run db:sync-and-export --workspace @toyverse/admin
```

The combined script itself applies sync and then export in order. To export the current database without syncing first, use `npm.cmd run db:export-xlsx --workspace @toyverse/admin`.

Workbooks are written beneath `exports/postgresql/` with a new timestamped name and are ignored by Git because they contain operational/customer data. The exporter is read-only, restricted to local `toyverse` on port `5433`, and omits password hashes, sessions and token hashes. Amount columns are numeric VND with a `₫` number format; text cells and workbook XML are UTF-8. Groups not present in the current Prisma schema (price history, suppliers/PO) get header-only sheets and are named in `ExportInfo`; no rows are fabricated. No Pre-order or Reviews data is exported.

## FIFO lot evidence and cost confirmation

Every new receipt/opening lot and returned-stock lot records a source document reference, the Admin user who confirmed the cost, and a confirmation timestamp. The operator must explicitly attest that they checked the document and cost. Checkout, inventory issue and customer fixtures only consume lots with all of those fields present. This records an accountable confirmation; the application cannot independently prove that a physical invoice is authentic. Existing lots from before the additive migration remain unconfirmed until the store reviews their documents and costs; they are not eligible for FIFO meanwhile.

## Owner bootstrap

The Admin login route supports first-owner bootstrap from the Admin process environment. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before starting Admin; the password must be at least 8 characters for bootstrap. Bootstrap occurs only when the entire `User` table is empty. Existing customer/staff/owner accounts are never upgraded or overwritten. When already configured, use the existing DB-backed Owner account; do not infer or reset its password from this documentation.

```powershell
$env:ADMIN_EMAIL = "toyversepage@gmail.com"
$env:ADMIN_PASSWORD = "<your-local-password-min-8-chars>"
npm.cmd run dev:admin
```

Do not commit these environment values or place real credentials in `.env.example`, source files, or logs. In production, supply them through the process secret manager.

## Customer order fixtures

The existing `db:customer-fixtures` runner is a separate, opt-in local-only flow. It requires two different available FIFO lots, each with a confirmed unit cost and an exact `OPENING`/`RECEIPT` document reference. It reads cost from PostgreSQL; the evidence manifest cannot supply price or cost. The runner must remain blocked until real receipt/opening evidence and costs have been confirmed in Admin. Never create an opening lot from catalog selling price.

## Sales test account

`db:sales-fixture` is a separate local-only dry-run by default. To apply, set `TOYVERSE_ENABLE_SAMPLE_FIXTURES=true` in the current Admin process and pass `--apply`. It creates only the `sales.toyverse@example.test` staff account (without a password) and a restricted `sales` role, printing a one-time 24-hour activation link (minimum 8-character password). It does not create inventory or orders. Existing accounts/passwords are never reset. The role is additionally restricted in `hasPermission`, so adding unrelated role permissions cannot grant Sales payment, inventory, return approval, refund or RBAC actions.

## Support and cancellation workflow

Customer support requests are stored as `SupportTicket` records and updated through the Admin support endpoint. Customers may request order cancellation while the order is `PENDING` or `PACKING`; only Owner may approve/reject. An approval restores stock from recorded FIFO allocations and leaves payment status unchanged so any money received is reconciled/refunded separately. Sales may read cancellation requests and respond to support, but the server blocks approval and payment/inventory actions.

## Pre-order removal

Pre-order tables, fields, API routes, Admin pages and permission keys were removed in a new migration after a preflight guard verified no campaign/reservation/order-line data existed. Catalog source entries marked as pre-order are not rewritten; the database migration and Customer fallback normalize those entries to out of stock until real inventory is received.
