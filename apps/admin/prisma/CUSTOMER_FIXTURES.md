# Customer test fixtures

The fixture runner creates two `@example.test` customer accounts and submits one ordinary COD checkout for each through the existing store API. Order lines are labeled `SAMPLE_FIXTURE`, remain unpaid, and must be treated as test-only. The checkout must allocate stock from the recorded FIFO lots; the runner never accepts a price or cost from its manifest.

## Preconditions

1. In Admin, record at least two real, available lots on two different SKUs. Each lot must have a source receipt/opening document checked by the operator and a confirmed unit cost. Do not use catalog selling price as cost.
2. Copy `customer-fixture-evidence.example.json` to `customer-fixture-evidence.json` in this folder. Fill `sku`, `lotCode` and the exact document reference saved in the corresponding `OPENING` or `RECEIPT` movement. Do not add a `unitCost` or `price`; that file is ignored by Git.
3. Ensure the local Customer API at `http://localhost:3001` and the local database in the existing `apps/admin/.env` are available. The runner refuses any database URL other than local `toyverse` on port `5433`.

## Preview, then apply

From the repository root, preview the checks without writes:

```powershell
npm.cmd run db:customer-fixtures --workspace @toyverse/admin
```

After reviewing the exact source documents and preview result, explicitly allow one local write run:

```powershell
$env:TOYVERSE_ENABLE_SAMPLE_FIXTURES = "true"
npm.cmd run db:customer-fixtures --workspace @toyverse/admin -- --apply
Remove-Item Env:TOYVERSE_ENABLE_SAMPLE_FIXTURES
```

The runner consumes one unit from each checked lot through `POST /api/store/orders`. It creates two COD orders in the initial `PENDING` state with payment still pending. The checkout note and customer/admin history label the orders as sample fixtures; do not pack, ship, reconcile, refund, or treat them as real sales. If a precondition fails, the runner stops before account creation.

## Test credentials

Email addresses use the reserved `@example.test` domain and are generated per run without a stored password; the runner prints a one-time 24-hour activation URL (minimum 8-character password). No default password or account credentials are committed to the repository. Activate and sign in at `http://localhost:3000/login`, then open `/account/history`.

If the runner reports that no FIFO lots are available, it writes no customer, order, payment, inventory, or credential records. Create only evidence-backed lots through the Admin inventory workflow and repeat the preview.
