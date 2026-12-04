BEGIN;

ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "passwordSetupRequired" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "passwordSetupTokenHash" TEXT;
ALTER TABLE "User" ADD COLUMN "passwordSetupExpiresAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_passwordSetupTokenHash_key" ON "User"("passwordSetupTokenHash");

CREATE TEMP TABLE "_ToyverseCompactIdMap" (
  "tableName" TEXT NOT NULL,
  "oldId" TEXT NOT NULL,
  "newId" TEXT NOT NULL,
  PRIMARY KEY ("tableName", "oldId")
);

DO $$
DECLARE
  entry RECORD;
BEGIN
  FOR entry IN
    SELECT * FROM (VALUES
      ('User', 'A', 'email LIKE ''toyverse.fixture.%@example.test'''),
      ('Customer', 'C', 'TRUE'),
      ('Order', 'O', 'TRUE'),
      ('OrderItem', 'OI', 'TRUE'),
      ('OrderStatusHistory', 'OH', 'TRUE'),
      ('Payment', 'P', 'TRUE'),
      ('PaymentReconciliation', 'RC', 'TRUE'),
      ('StockLot', 'L', 'TRUE'),
      ('FifoAllocation', 'FA', 'TRUE'),
      ('InventoryMovement', 'IM', 'TRUE'),
      ('CancelRequest', 'CR', 'TRUE'),
      ('ReturnRequest', 'RR', 'TRUE'),
      ('ReturnItem', 'RI', 'TRUE'),
      ('Refund', 'RF', 'TRUE'),
      ('SupportTicket', 'ST', 'TRUE'),
      ('AuditLog', 'AL', 'TRUE')
    ) AS config("tableName", "prefix", "filterSql")
  LOOP
    EXECUTE format(
      'INSERT INTO "_ToyverseCompactIdMap" ("tableName", "oldId", "newId") SELECT %L, "id", %L || lpad(row_number() OVER (ORDER BY "id")::text, 6, ''0'') FROM %I WHERE (%s) AND "id" !~ %L',
      entry."tableName", entry."prefix", entry."tableName", entry."filterSql", '^' || entry."prefix" || '[0-9]{6}$'
    );
  END LOOP;

  FOR entry IN SELECT * FROM "_ToyverseCompactIdMap" LOOP
    EXECUTE format(
      'UPDATE "AuditLog" SET "entityId" = %L WHERE "entity" = %L AND "entityId" = %L',
      entry."newId", entry."tableName", entry."oldId"
    );
  END LOOP;

  FOR entry IN SELECT DISTINCT "tableName" FROM "_ToyverseCompactIdMap" LOOP
    EXECUTE format(
      'UPDATE %I target SET "id" = map."newId" FROM "_ToyverseCompactIdMap" map WHERE map."tableName" = %L AND target."id" = map."oldId"',
      entry."tableName", entry."tableName"
    );
  END LOOP;
END $$;

DO $$
DECLARE
  entry RECORD;
  latest_value BIGINT;
BEGIN
  FOR entry IN
    SELECT * FROM (VALUES
      ('User', 'A', 'tv_user_id_seq'),
      ('Customer', 'C', 'tv_customer_id_seq'),
      ('Order', 'O', 'tv_order_id_seq'),
      ('OrderItem', 'OI', 'tv_order_item_id_seq'),
      ('OrderStatusHistory', 'OH', 'tv_order_history_id_seq'),
      ('Payment', 'P', 'tv_payment_id_seq'),
      ('PaymentReconciliation', 'RC', 'tv_reconciliation_id_seq'),
      ('StockLot', 'L', 'tv_stock_lot_id_seq'),
      ('FifoAllocation', 'FA', 'tv_fifo_allocation_id_seq'),
      ('InventoryMovement', 'IM', 'tv_inventory_movement_id_seq'),
      ('CancelRequest', 'CR', 'tv_cancel_request_id_seq'),
      ('ReturnRequest', 'RR', 'tv_return_request_id_seq'),
      ('ReturnItem', 'RI', 'tv_return_item_id_seq'),
      ('Refund', 'RF', 'tv_refund_id_seq'),
      ('SupportTicket', 'ST', 'tv_support_ticket_id_seq'),
      ('AuditLog', 'AL', 'tv_audit_log_id_seq')
    ) AS config("tableName", "prefix", "sequenceName")
  LOOP
    EXECUTE format('CREATE SEQUENCE IF NOT EXISTS %I', entry."sequenceName");
    EXECUTE format(
      'SELECT COALESCE(MAX(substring("id" from %s)::bigint), 0) FROM %I WHERE "id" ~ %L',
      length(entry."prefix") + 1, entry."tableName", '^' || entry."prefix" || '[0-9]{6}$'
    ) INTO latest_value;
    PERFORM setval(entry."sequenceName", GREATEST(latest_value, 1), latest_value > 0);
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN "id" SET DEFAULT (%L::text || lpad(nextval(%L::regclass)::text, 6, ''0''::text))',
      entry."tableName", entry."prefix", entry."sequenceName"
    );
  END LOOP;
END $$;

UPDATE "User"
SET "passwordHash" = NULL, "passwordSetupRequired" = true
WHERE "email" LIKE 'toyverse.fixture.%@example.test';

WITH numbered AS (
  SELECT "id", '09' || lpad(row_number() OVER (ORDER BY "email")::text, 8, '0') AS phone
  FROM "User"
  WHERE "email" LIKE 'toyverse.fixture.%@example.test'
)
UPDATE "User" u SET "phone" = numbered.phone FROM numbered WHERE u."id" = numbered."id";

UPDATE "Order" o SET "phone" = u."phone"
FROM "User" u WHERE o."userId" = u."id" AND u."email" LIKE 'toyverse.fixture.%@example.test';
UPDATE "SupportTicket" t SET "phone" = u."phone"
FROM "User" u WHERE t."userId" = u."id" AND u."email" LIKE 'toyverse.fixture.%@example.test';

DELETE FROM "Refund" r USING "ReturnRequest" rr
WHERE r."returnRequestId" = rr."id" AND rr."status" = 'REQUESTED' AND r."idempotencyKey" LIKE 'sample-refund-%';

UPDATE "StockLot"
SET "costConfirmedAt" = NULL, "costConfirmedById" = NULL
WHERE "lotCode" LIKE 'TV-SAMPLE-LOT-%'
  AND "sourceDocumentReference" LIKE 'SAMPLE-NONACCOUNTING-RECEIPT-%';

UPDATE "Product" p SET "soldCount" = COALESCE((
  SELECT SUM(oi."quantity")::INTEGER
  FROM "OrderItem" oi JOIN "Order" o ON o."id" = oi."orderId"
  WHERE oi."productId" = p."id" AND o."status" = 'COMPLETED'
    AND o."customerNote" LIKE 'SAMPLE_FIXTURE%'
), 0);

DROP TABLE "_ToyverseCompactIdMap";
COMMIT;
