import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";

dotenv.config({ path: process.env.ADMIN_ENV_FILE || ".env" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required; this fixture never edits environment configuration.");
const databaseUrl = new URL(process.env.DATABASE_URL);
if (!["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname.replace(/^\[|\]$/g, "")) || databaseUrl.port !== "5433" || databaseUrl.pathname !== "/toyverse") {
  throw new Error("Refusing fixture access outside local PostgreSQL 127.0.0.1:5433/toyverse.");
}
if (process.env.NODE_ENV === "production") throw new Error("Refusing to create demo records in production.");

const apply = process.argv.includes("--apply");
const fixtureMarker = "SAMPLE_FIXTURE — dữ liệu giả lập phục vụ kiểm thử; không dùng giao nhận/thanh toán/kế toán thật.";
const costEvidence = [
  { sku: "TV-0001", lots: [{ code: "TV-SAMPLE-LOT-0001-A", unitCost: 1_731_101, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0001-A" }, { code: "TV-SAMPLE-LOT-0001-B", unitCost: 1_811_203, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0001-B" }] },
  { sku: "TV-0002", lots: [{ code: "TV-SAMPLE-LOT-0002-A", unitCost: 842_301, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0002-A" }, { code: "TV-SAMPLE-LOT-0002-B", unitCost: 886_519, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0002-B" }] },
  { sku: "TV-0003", lots: [{ code: "TV-SAMPLE-LOT-0003-A", unitCost: 472_007, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0003-A" }, { code: "TV-SAMPLE-LOT-0003-B", unitCost: 498_121, document: "SAMPLE-NONACCOUNTING-RECEIPT-2026-12-03-TV0003-B" }] },
];
const sampleEmails = Array.from({ length: 30 }, (_, i) => `toyverse.fixture.${String(i + 1).padStart(2, "0")}@example.test`);
const { PrismaClient } = await import("../src/generated/prisma/client.ts");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const countFields = ["user", "customer", "product", "stockLot", "inventoryMovement", "order", "orderItem", "orderStatusHistory", "payment", "paymentReconciliation", "fifoAllocation", "cancelRequest", "returnRequest", "returnItem", "refund", "supportTicket", "auditLog"];
const countSnapshot = async (db) => Object.fromEntries(await Promise.all(countFields.map(async (key) => [key, await db[key].count()])));

try {
  const before = await countSnapshot(prisma);
  const owner = await prisma.user.findUnique({ where: { email: "toyversepage@gmail.com" }, select: { id: true, role: true } });
  const sales = await prisma.user.findUnique({ where: { email: "sales.toyverse@example.test" }, select: { id: true, role: true } });
  if (!owner || owner.role !== "OWNER" || !sales || sales.role !== "STAFF") throw new Error("Expected Owner and Sales accounts are missing or have unexpected roles; no fixture changes were made.");

  const alreadyThere = await prisma.user.count({ where: { email: { in: sampleEmails } } });
  if (alreadyThere) {
    if (alreadyThere === 30 && before.stockLot >= 6 && before.order >= 25 && before.payment >= 25) {
      console.log(JSON.stringify({ mode: "ALREADY_PRESENT", before, after: before, customers: alreadyThere, note: "Fixture records were left untouched; export may proceed." }, null, 2));
    } else throw new Error(`Found ${alreadyThere} fixture customer accounts with an incomplete fixture set. Refusing to duplicate or repair records implicitly.`);
  } else if (costEvidence.some(({ document }) => document.startsWith("SAMPLE-NONACCOUNTING-RECEIPT-"))) {
    console.log(JSON.stringify({ mode: "BLOCKED_NO_VERIFIED_COST_EVIDENCE", before, wroteRecords: false, note: "No new FIFO lots or orders were created because the configured references are explicitly synthetic. Supply actual receipt documents and confirmed unit costs before creating orderable inventory." }, null, 2));
  } else {
    const products = await prisma.product.findMany({ where: { sku: { in: costEvidence.map(({ sku }) => sku) } }, select: { id: true, sku: true, name: true, slug: true, imageKey: true, dataStatus: true, imageStatus: true, price: true, stock: true, status: true } });
    if (products.length !== costEvidence.length) throw new Error("The three selected SKUs must exist in the synchronized catalog.");
    const productBySku = new Map(products.map((product) => [product.sku, product]));
    for (const evidence of costEvidence) {
      const product = productBySku.get(evidence.sku);
      const existingLots = await prisma.stockLot.count({ where: { productId: product.id } });
      if (existingLots || !Number.isInteger(product.stock) || product.stock < 2 || product.status !== "IN_STOCK") throw new Error(`${evidence.sku} must have positive catalog stock and no existing lots; refusing to relabel existing inventory.`);
    }
    if (before.customer || before.order || before.stockLot || before.inventoryMovement || before.payment || before.fifoAllocation || before.cancelRequest || before.returnRequest || before.supportTicket) {
      throw new Error("Expected a clean workflow baseline. Found existing workflow records; inspect before applying sample fixtures.");
    }
    const plan = { mode: apply ? "APPLY" : "DRY_RUN", databaseTarget: `${databaseUrl.hostname}:${databaseUrl.port}${databaseUrl.pathname}`, ownerPreserved: true, salesPreserved: true, sampleCustomers: 30, accountsCreatedWithoutPassword: true, orderStates: { PENDING: 5, PACKING: 5, SHIPPING: 5, DELIVERED: 5, COMPLETED: 5 }, sampleFifoLots: 6, skuOpeningUnits: Object.fromEntries(products.map((product) => [product.sku, product.stock])), syntheticUnitCostsVND: costEvidence.flatMap(({ sku, lots }) => lots.map(({ code, unitCost, document }) => ({ sku, lotCode: code, unitCostVND: unitCost, documentReference: document }))), costsAndReceiptsAreAccountingEvidence: false, before };
    console.log(JSON.stringify(plan, null, 2));
    if (!apply) {
      console.log("Dry run only. Apply through db:sync-and-export or rerun this script with --apply. Synthetic costs/documents are explicit test values, not actual supplier evidence.");
    } else {
      await prisma.$transaction(async (tx) => {
        const productsLocked = await tx.$queryRaw`SELECT "id", "sku", "stock", "status" FROM "Product" WHERE "sku" IN ('TV-0001','TV-0002','TV-0003') ORDER BY "sku" FOR UPDATE`;
        if (productsLocked.length !== 3 || productsLocked.some((row) => row.status !== "IN_STOCK" || row.stock < 2)) throw new Error("Selected product stock changed during fixture preflight.");
        const actorsBySku = new Map(productsLocked.map((row) => [row.sku, productBySku.get(row.sku)]));
        const fifoBySku = new Map();
        const receivedAt = [new Date("2026-10-01T00:00:00.000Z"), new Date("2026-11-01T00:00:00.000Z")];

        for (const evidence of costEvidence) {
          const product = actorsBySku.get(evidence.sku);
          const quantities = [Math.floor(product.stock / 2), product.stock - Math.floor(product.stock / 2)];
          const lots = [];
          for (let i = 0; i < evidence.lots.length; i++) {
            const lotEvidence = evidence.lots[i];
            const lot = await tx.stockLot.create({ data: { productId: product.id, lotCode: lotEvidence.code, quantityReceived: quantities[i], quantityRemaining: quantities[i], unitCost: lotEvidence.unitCost, sourceDocumentReference: lotEvidence.document, costConfirmedAt: new Date("2026-12-03T00:00:00.000Z"), costConfirmedById: owner.id, receivedAt: receivedAt[i] } });
            await tx.inventoryMovement.create({ data: { productId: product.id, stockLotId: lot.id, type: "OPENING", quantity: quantities[i], reason: `${fixtureMarker} Giá vốn được khai báo tường minh trong fixture; không lấy từ giá bán.`, reference: lotEvidence.document, actorId: owner.id, idempotencyKey: `sample-opening-${lot.id}` } });
            await tx.auditLog.create({ data: { actorId: owner.id, action: "inventory.sample_fixture_opening", entity: "StockLot", entityId: lot.id, details: { sku: evidence.sku, documentReference: lotEvidence.document, syntheticUnitCostVND: lotEvidence.unitCost, accountingEvidence: false, marker: fixtureMarker } } });
            lots.push({ ...lot, available: quantities[i] });
          }
          fifoBySku.set(evidence.sku, lots);
        }

        const customers = [];
        for (let i = 0; i < 30; i++) {
          const suffix = String(i + 1).padStart(2, "0");
          const name = `Khách mẫu Toyverse ${suffix}`;
          const phone = `09000000${suffix}`;
          const address = { provinceName: "Hồ Chí Minh (TEST)", wardName: "Linh Xuân (TEST)", streetAddress: `Địa chỉ thử nghiệm ${suffix} — không giao hàng thật` };
          const user = await tx.user.create({ data: { email: sampleEmails[i], username: `toyverse_fixture_${suffix}`, passwordHash: null, passwordSetupRequired: true, name, phone, role: "CUSTOMER", customer: { create: { ...address } } }, include: { customer: true } });
          customers.push({ user, customer: user.customer, name, phone, address });
          if (i === 0 || i === 24 || i === 29) await tx.auditLog.create({ data: { actorId: owner.id, action: "customer.sample_fixture_created", entity: "User", entityId: user.id, details: { email: user.email, marker: fixtureMarker } } });
        }

        const orderIds = [];
        const lifecycle = ["PENDING", "PACKING", "SHIPPING", "DELIVERED", "COMPLETED"];
        for (let i = 0; i < 25; i++) {
          const stage = lifecycle[Math.floor(i / 5)];
          const sku = costEvidence[i % costEvidence.length].sku;
          const product = actorsBySku.get(sku);
          const lots = fifoBySku.get(sku);
          const unitPrice = product.price;
          const shippingFee = unitPrice >= 999_000 ? 0 : 30_000;
          const shippingRule = shippingFee === 0 ? "FREE_THRESHOLD" : "STANDARD_FEE";
          const total = unitPrice + shippingFee;
          const orderCode = `TV-SAMPLE-20261203-${String(i + 1).padStart(4, "0")}`;
          const customer = customers[i];
          const paymentMethod = i % 2 === 0 ? "COD" : "BANK";
          const order = await tx.order.create({ data: {
            orderCode, idempotencyKey: `sample-fixture-order-${String(i + 1).padStart(4, "0")}`,
            userId: customer.user.id, customerId: customer.customer.id,
            recipientName: customer.name, phone: customer.phone, email: customer.user.email,
            provinceName: customer.address.provinceName, wardName: customer.address.wardName, streetAddress: customer.address.streetAddress,
            customerNote: fixtureMarker, internalNote: fixtureMarker,
            subtotal: unitPrice, shippingFee, shippingRule, discount: 0, total, status: "PENDING",
          } });
          const item = await tx.orderItem.create({ data: { orderId: order.id, productId: product.id, sku, productName: product.name, productSlug: product.slug, imageKey: product.imageKey, productDataStatus: product.dataStatus, imageVerificationStatus: product.imageStatus, quantity: 1, unitPrice, lineTotal: unitPrice, costOfGoods: null } });
          await tx.orderStatusHistory.create({ data: { orderId: order.id, actorId: owner.id, toStatus: "PENDING", note: `${fixtureMarker} Tiếp nhận đơn mẫu.` } });
          let currentStatus = "PENDING";
          const path = ["PACKING", "SHIPPING", "DELIVERED", "COMPLETED"].slice(0, lifecycle.indexOf(stage));
          for (const nextStatus of path) {
            await tx.orderStatusHistory.create({ data: { orderId: order.id, actorId: owner.id, fromStatus: currentStatus, toStatus: nextStatus, note: `${fixtureMarker} Chuyển trạng thái giả lập.` } });
            currentStatus = nextStatus;
          }
          if (stage !== "PENDING") await tx.order.update({ where: { id: order.id }, data: { status: stage } });

          const paymentStatus = stage === "COMPLETED" && paymentMethod === "BANK" ? "PAID" : "PENDING";
          const payment = await tx.payment.create({ data: { orderId: order.id, method: paymentMethod, amount: total, status: paymentStatus } });
          if (paymentStatus === "PAID") {
            await tx.paymentReconciliation.create({ data: { paymentId: payment.id, actorId: owner.id, reference: `SAMPLE-MANUAL-QR-${String(i + 1).padStart(4, "0")}`, note: `${fixtureMarker} Trạng thái PAID giả lập do tác vụ fixture; không có giao dịch ngân hàng thật.`, result: "PAID", idempotencyKey: `sample-reconcile-${String(i + 1).padStart(4, "0")}` } });
            await tx.auditLog.create({ data: { actorId: owner.id, action: "payment.sample_fixture_manual_reconciliation", entity: "Payment", entityId: payment.id, details: { orderCode, method: paymentMethod, reference: `SAMPLE-MANUAL-QR-${String(i + 1).padStart(4, "0")}`, actualBankTransfer: false, marker: fixtureMarker } } });
          }

          let quantityToAllocate = 1;
          let totalCost = 0;
          for (const lot of lots) {
            if (!quantityToAllocate) break;
            const taken = Math.min(quantityToAllocate, lot.available);
            if (!taken) continue;
            const update = await tx.stockLot.updateMany({ where: { id: lot.id, quantityRemaining: { gte: taken } }, data: { quantityRemaining: { decrement: taken } } });
            if (update.count !== 1) throw new Error(`FIFO lot changed while writing sample order ${orderCode}.`);
            const cost = lot.unitCost * taken;
            await tx.fifoAllocation.create({ data: { stockLotId: lot.id, orderItemId: item.id, quantity: taken, unitCost: lot.unitCost, totalCost: cost } });
            await tx.inventoryMovement.create({ data: { productId: product.id, stockLotId: lot.id, type: "SALE", quantity: -taken, reason: `${fixtureMarker} Xuất FIFO cho ${orderCode}.`, reference: orderCode, actorId: owner.id, idempotencyKey: `sample-sale-${orderCode}-${lot.id}` } });
            lot.available -= taken;
            quantityToAllocate -= taken;
            totalCost += cost;
          }
          if (quantityToAllocate) throw new Error(`Insufficient explicitly costed sample lot for ${orderCode}.`);
          await tx.orderItem.update({ where: { id: item.id }, data: { costOfGoods: totalCost } });
          const productUpdate = await tx.product.updateMany({ where: { id: product.id, stock: { gte: 1 } }, data: { stock: { decrement: 1 } } });
          if (productUpdate.count !== 1) throw new Error(`Product stock changed while writing sample order ${orderCode}.`);
          await tx.auditLog.create({ data: { actorId: owner.id, action: "order.sample_fixture_created", entity: "Order", entityId: order.id, details: { orderCode, lifecycle: stage, paymentMethod, paymentStatus, sku, shippingFeeVND: shippingFee, totalVND: total, marker: fixtureMarker } } });
          orderIds.push({ order, stage, item, payment, customer });
        }

        for (const { order, stage, item, payment, customer } of orderIds) {
          if (stage === "PENDING" && Number(order.orderCode.slice(-2)) <= 4) {
            const request = await tx.cancelRequest.create({ data: { orderId: order.id, customerId: customer.customer.id, reason: "OTHER", customerNote: `${fixtureMarker} Yêu cầu hủy kiểm thử.`, status: "REQUESTED" } });
            await tx.auditLog.create({ data: { actorId: owner.id, action: "cancellation.sample_fixture_created", entity: "CancelRequest", entityId: request.id, details: { orderCode: order.orderCode, marker: fixtureMarker } } });
          }
          if ((stage === "DELIVERED" || stage === "COMPLETED") && Number(order.orderCode.slice(-2)) <= 23) {
            const request = await tx.returnRequest.create({ data: { orderId: order.id, customerId: customer.customer.id, reason: "OTHER", customerNote: `${fixtureMarker} Yêu cầu đổi/trả giả lập; chưa nhận hàng hoàn và không nhập lại kho.`, status: "REQUESTED" } });
            await tx.returnItem.create({ data: { returnRequestId: request.id, orderItemId: item.id, quantity: 1, receivedQuantity: 0, inspectedCondition: null, restockable: false } });
            await tx.refund.create({ data: { returnRequestId: request.id, paymentId: payment.id, amount: order.total, status: "PENDING", idempotencyKey: `sample-refund-${order.orderCode}` } });
            await tx.auditLog.create({ data: { actorId: owner.id, action: "return.sample_fixture_created", entity: "ReturnRequest", entityId: request.id, details: { orderCode: order.orderCode, receivedQuantity: 0, restockable: false, marker: fixtureMarker } } });
          }
        }

        for (let i = 0; i < 18; i++) {
          const customer = customers[i];
          const linkedOrder = orderIds[i];
          const ticket = await tx.supportTicket.create({ data: { userId: customer.user.id, customerName: customer.name, email: customer.user.email, phone: customer.phone, orderReference: linkedOrder?.order.orderCode ?? null, addressText: `${customer.address.streetAddress}, ${customer.address.wardName}, ${customer.address.provinceName}`, issue: ["ORDER_STATUS", "PAYMENT", "PRODUCT", "OTHER"][i % 4], message: `${fixtureMarker} Phiếu hỗ trợ số ${String(i + 1).padStart(2, "0")}.`, status: i % 4 === 0 ? "IN_PROGRESS" : "OPEN" } });
          if (i < 4) await tx.auditLog.create({ data: { actorId: owner.id, action: "support.sample_fixture_created", entity: "SupportTicket", entityId: ticket.id, details: { customerEmail: customer.user.email, marker: fixtureMarker } } });
        }

        for (const { sku, lots } of costEvidence) {
          const product = actorsBySku.get(sku);
          const remaining = await tx.stockLot.aggregate({ where: { productId: product.id }, _sum: { quantityRemaining: true } });
          const current = await tx.product.findUniqueOrThrow({ where: { id: product.id }, select: { stock: true } });
          const received = (await tx.stockLot.aggregate({ where: { productId: product.id }, _sum: { quantityReceived: true } }))._sum.quantityReceived ?? 0;
          const allocated = (await tx.fifoAllocation.aggregate({ where: { stockLot: { productId: product.id } }, _sum: { quantity: true } }))._sum.quantity ?? 0;
          if (received - allocated !== remaining._sum.quantityRemaining) throw new Error(`Received minus allocated quantity does not match remaining FIFO for ${sku}.`);
          if (remaining._sum.quantityRemaining !== current.stock) throw new Error(`FIFO remaining quantity does not equal Product.stock for ${sku}.`);
        }
      }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 120000 });
      const after = await countSnapshot(prisma);
      console.log(JSON.stringify({ mode: "APPLIED", before, after, delta: Object.fromEntries(countFields.map((key) => [key, after[key] - before[key]])), customerEmails: sampleEmails, passwordsConfigured: false, note: "Customer fixture accounts have no password. An Owner must issue a single-use password setup link. Synthetic lot documents, unit costs, orders, and payment reconciliations are marked SAMPLE_FIXTURE; no real supplier, shipment, cash, or bank evidence is represented." }, null, 2));
    }
  }
} finally {
  await prisma.$disconnect();
}
