import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dotenv = require("dotenv");
const pg = require("pg");
const { Client } = pg;

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultAdminEnvPath = resolve(scriptDir, "../.env");
dotenv.config({ path: process.env.ADMIN_ENV_FILE || defaultAdminEnvPath });

const apply = process.argv.includes("--apply");
const sourceUrlRaw = process.env.DATABASE_URL?.trim();
const targetUrlRaw = process.env.TARGET_DATABASE_URL?.trim();

if (!sourceUrlRaw) {
  throw new Error("Missing local DATABASE_URL in apps/admin/.env.");
}
const sourceUrl = new URL(sourceUrlRaw);
if (
  !["127.0.0.1", "localhost", "::1"].includes(sourceUrl.hostname.replace(/^\[|\]$/g, "")) ||
  sourceUrl.port !== "5433" ||
  sourceUrl.pathname !== "/toyverse"
) {
  throw new Error("Refusing sync: source DATABASE_URL must be local 127.0.0.1:5433/toyverse.");
}

// Strict FK-safe topological order; UserSession is deliberately excluded so local sessions never transfer to cloud.
const TABLES = [
  "Category",
  "Brand",
  "ProductMedia",
  "Product",
  "Role",
  "Permission",
  "RolePermission",
  "User",
  "UserRoleAssignment",
  "Customer",
  "StockLot",
  "Order",
  "OrderItem",
  "OrderStatusHistory",
  "FifoAllocation",
  "InventoryMovement",
  "Payment",
  "PaymentReconciliation",
  "CancelRequest",
  "ReturnRequest",
  "ReturnItem",
  "Refund",
  "SupportTicket",
  "AuditLog",
];

const SEQUENCES = [
  ["User", "A", "tv_user_id_seq"],
  ["Customer", "C", "tv_customer_id_seq"],
  ["Order", "O", "tv_order_id_seq"],
  ["OrderItem", "OI", "tv_order_item_id_seq"],
  ["OrderStatusHistory", "OH", "tv_order_history_id_seq"],
  ["Payment", "P", "tv_payment_id_seq"],
  ["PaymentReconciliation", "RC", "tv_reconciliation_id_seq"],
  ["StockLot", "L", "tv_stock_lot_id_seq"],
  ["FifoAllocation", "FA", "tv_fifo_allocation_id_seq"],
  ["InventoryMovement", "IM", "tv_inventory_movement_id_seq"],
  ["CancelRequest", "CR", "tv_cancel_request_id_seq"],
  ["ReturnRequest", "RR", "tv_return_request_id_seq"],
  ["ReturnItem", "RI", "tv_return_item_id_seq"],
  ["Refund", "RF", "tv_refund_id_seq"],
  ["SupportTicket", "ST", "tv_support_ticket_id_seq"],
  ["AuditLog", "AL", "tv_audit_log_id_seq"],
];

const source = new Client({ connectionString: sourceUrlRaw });
await source.connect();

try {
  // Read column metadata & rows from local PostgreSQL
  const dataset = {};
  const counts = {};
  for (const table of TABLES) {
    const colRes = await source.query(
      `SELECT column_name, data_type, udt_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1
       ORDER BY ordinal_position`,
      [table],
    );
    const columns = colRes.rows.map((r) => ({
      name: r.column_name,
      dataType: r.data_type,
      udtName: r.udt_name,
    }));
    const rowRes = await source.query(`SELECT * FROM "${table}"`);
    dataset[table] = { columns, rows: rowRes.rows };
    counts[table] = rowRes.rows.length;
  }

  // Validate source invariants before touching cloud DB
  const unconfirmedLots = dataset.StockLot.rows.filter(
    (l) => !l.costConfirmedAt || !l.sourceDocumentReference || String(l.sourceDocumentReference).toUpperCase().startsWith("SAMPLE-"),
  );
  if (unconfirmedLots.length > 0) {
    throw new Error(`Refusing sync: found ${unconfirmedLots.length} unconfirmed or SAMPLE- FIFO stock lots in source DB.`);
  }
  const preorderProducts = dataset.Product.rows.filter((p) => ["PREORDER", "PRE_ORDER"].includes(String(p.status).toUpperCase()));
  if (preorderProducts.length > 0) {
    throw new Error(`Refusing sync: found ${preorderProducts.length} PREORDER products in source DB.`);
  }

  if (!apply) {
    console.log(
      JSON.stringify(
        {
          mode: "DRY_RUN",
          source: "localhost:5433/toyverse",
          excludedTables: ["UserSession", "_prisma_migrations"],
          invariantsChecked: {
            unconfirmedOrSampleLots: 0,
            preorderProducts: 0,
          },
          rowCounts: counts,
          note: "Pass --apply with TARGET_DATABASE_URL set to Neon DATABASE_URL_UNPOOLED to apply atomically.",
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  if (!targetUrlRaw) {
    throw new Error("TARGET_DATABASE_URL is required when running with --apply (use Neon DATABASE_URL_UNPOOLED).");
  }
  const targetUrl = new URL(targetUrlRaw);
  const targetHost = targetUrl.hostname.replace(/^\[|\]$/g, "");
  if (["127.0.0.1", "localhost", "::1"].includes(targetHost)) {
    throw new Error("Refusing sync: TARGET_DATABASE_URL must point to Cloud PostgreSQL (not localhost).");
  }

  const target = new Client({ connectionString: targetUrlRaw });
  await target.connect();

  try {
    // Ensure target has Prisma migrations applied
    const migRes = await target.query(`SELECT COUNT(*)::int AS cnt FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`);
    if ((migRes.rows[0]?.cnt ?? 0) < 9) {
      throw new Error(`Target DB has only ${migRes.rows[0]?.cnt ?? 0} applied migrations; run prisma migrate deploy first.`);
    }

    await target.query("BEGIN");
    try {
      // Clear business tables cleanly without touching _prisma_migrations
      const truncateList = ["UserSession", ...TABLES].map((t) => `"${t}"`).join(", ");
      await target.query(`TRUNCATE TABLE ${truncateList} RESTART IDENTITY CASCADE`);

      for (const table of TABLES) {
        const { columns, rows } = dataset[table];
        if (!rows.length) continue;
        const colNamesSql = columns.map((c) => `"${c.name}"`).join(", ");
        const placeholders = columns
          .map((c, idx) => {
            if (c.dataType === "jsonb") return `$${idx + 1}::jsonb`;
            if (c.dataType === "json") return `$${idx + 1}::json`;
            return `$${idx + 1}`;
          })
          .join(", ");
        const insertSql = `INSERT INTO "${table}" (${colNamesSql}) VALUES (${placeholders})`;

        for (const row of rows) {
          const values = columns.map((c) => {
            const val = row[c.name];
            if (val === null || val === undefined) return null;
            if (c.dataType === "jsonb" || c.dataType === "json") return JSON.stringify(val);
            return val;
          });
          await target.query(insertSql, values);
        }
      }

      // Sync all 16 compact ID sequences so future inserts on Neon never collide
      const syncedSequences = {};
      for (const [table, prefix, seqName] of SEQUENCES) {
        const maxRes = await target.query(
          `SELECT COALESCE(MAX(substring("id" FROM $1)::bigint), 0)::bigint AS max_val
           FROM "${table}"
           WHERE "id" ~ $2`,
          [prefix.length + 1, `^${prefix}[0-9]{6}$`],
        );
        const maxVal = Number(maxRes.rows[0]?.max_val ?? 0);
        await target.query(`SELECT setval($1, $2, $3)`, [seqName, Math.max(maxVal, 1), maxVal > 0]);
        syncedSequences[seqName] = maxVal;
      }

      // Post-sync invariant verification inside transaction
      const [prodCheck, lotCheck, sessCheck] = await Promise.all([
        target.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'IN_STOCK')::int AS in_stock, COALESCE(SUM(stock),0)::int AS total_stock, COUNT(*) FILTER (WHERE sale > 0 AND "oldPrice" > price)::int AS discounted FROM "Product"`),
        target.query(`SELECT COUNT(*)::int AS total, COALESCE(SUM("quantityRemaining"),0)::int AS rem, COUNT(*) FILTER (WHERE "costConfirmedAt" IS NULL OR "sourceDocumentReference" IS NULL OR "sourceDocumentReference" LIKE 'SAMPLE-%')::int AS invalid FROM "StockLot"`),
        target.query(`SELECT COUNT(*)::int AS cnt FROM "UserSession"`),
      ]);

      if (lotCheck.rows[0].invalid !== 0) {
        throw new Error("Post-sync check failed: invalid FIFO lot detected on target.");
      }
      if (prodCheck.rows[0].total_stock !== lotCheck.rows[0].rem) {
        throw new Error(`Post-sync stock mismatch: Product.stock=${prodCheck.rows[0].total_stock} vs StockLot.rem=${lotCheck.rows[0].rem}`);
      }
      if (sessCheck.rows[0].cnt !== 0) {
        throw new Error("Post-sync check failed: UserSession must remain empty.");
      }

      await target.query("COMMIT");
      console.log(
        JSON.stringify(
          {
            status: "SYNC_LOCAL_TO_CLOUD_COMPLETED",
            targetHost,
            targetDatabase: targetUrl.pathname.replace(/^\/+/, ""),
            rowCounts: counts,
            verified: {
              products: prodCheck.rows[0],
              stockLots: lotCheck.rows[0],
              userSessions: sessCheck.rows[0].cnt,
              sequencesAligned: Object.keys(syncedSequences).length,
            },
          },
          null,
          2,
        ),
      );
    } catch (err) {
      await target.query("ROLLBACK");
      throw err;
    }
  } finally {
    await target.end();
  }
} finally {
  await source.end();
}
