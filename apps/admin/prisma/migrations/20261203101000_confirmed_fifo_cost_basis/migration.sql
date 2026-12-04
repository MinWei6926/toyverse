-- Add explicit source-document and operator-confirmation metadata for cost-bearing stock lots.
-- Existing lots remain unconfirmed (NULL) and cannot be consumed until reviewed.
ALTER TABLE "StockLot"
  ADD COLUMN "sourceDocumentReference" TEXT,
  ADD COLUMN "costConfirmedAt" TIMESTAMP(3),
  ADD COLUMN "costConfirmedById" TEXT;

CREATE INDEX "StockLot_productId_costConfirmedAt_receivedAt_idx"
  ON "StockLot"("productId", "costConfirmedAt", "receivedAt");

ALTER TABLE "StockLot"
  ADD CONSTRAINT "StockLot_costConfirmedById_fkey"
  FOREIGN KEY ("costConfirmedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
