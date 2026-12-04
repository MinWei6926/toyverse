DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "PreOrderCampaign")
     OR EXISTS (SELECT 1 FROM "PreOrderReservation")
     OR EXISTS (SELECT 1 FROM "Order" WHERE "containsPreOrder")
     OR EXISTS (SELECT 1 FROM "OrderItem" WHERE "isPreOrder") THEN
    RAISE EXCEPTION 'Pre-order rows exist; export/review them before applying removal migration';
  END IF;
END $$;

UPDATE "Product"
SET "status" = CASE WHEN "stock" > 0 THEN 'IN_STOCK' ELSE 'OUT_OF_STOCK' END
WHERE upper("status") IN ('PREORDER', 'PRE_ORDER');

DROP TABLE "PreOrderReservation";
DROP TABLE "PreOrderCampaign";
ALTER TABLE "Order" DROP COLUMN "containsPreOrder";
ALTER TABLE "OrderItem" DROP COLUMN "isPreOrder";
DROP TYPE "ReservationStatus";
DROP TYPE "PreOrderStatus";

CREATE TYPE "CancelRequestStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED');
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

CREATE TABLE "CancelRequest" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "customerNote" TEXT,
  "status" "CancelRequestStatus" NOT NULL DEFAULT 'REQUESTED',
  "reviewerId" TEXT,
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CancelRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CancelRequest_orderId_key" ON "CancelRequest"("orderId");
ALTER TABLE "CancelRequest" ADD CONSTRAINT "CancelRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CancelRequest" ADD CONSTRAINT "CancelRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "SupportTicket" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "customerName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "orderReference" TEXT,
  "addressText" TEXT,
  "issue" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
  "staffResponse" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");
CREATE INDEX "SupportTicket_email_createdAt_idx" ON "SupportTicket"("email", "createdAt");
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
