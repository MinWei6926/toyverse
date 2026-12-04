import dotenv from "dotenv";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { deflateRawSync } from "node:zlib";
import { PrismaPg } from "@prisma/adapter-pg";

dotenv.config({ path: process.env.ADMIN_ENV_FILE || ".env" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing; load the existing Admin environment without changing it.");
const databaseUrl = new URL(process.env.DATABASE_URL);
if (!["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname.replace(/^\[|\]$/g, "")) || databaseUrl.port !== "5433" || databaseUrl.pathname !== "/toyverse") {
  throw new Error("Refusing Excel export: this command only reads local toyverse PostgreSQL on 127.0.0.1:5433.");
}

const { PrismaClient } = await import("../src/generated/prisma/client.ts");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const outputDirectory = resolve(process.cwd(), "../../exports/postgresql");

const xml = (value) => String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const isConfirmedLot = (lot) => Boolean(lot.costConfirmedAt && lot.sourceDocumentReference && !String(lot.sourceDocumentReference).toUpperCase().startsWith("SAMPLE-"));
const colName = (number) => { let n = number; let value = ""; while (n > 0) { const rem = (n - 1) % 26; value = String.fromCharCode(65 + rem) + value; n = Math.floor((n - 1) / 26); } return value; };
const iso = (date) => date instanceof Date ? date.toISOString() : date;
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const { name, content } of files) {
    const fileName = Buffer.from(name, "utf8");
    const raw = Buffer.from(content, "utf8");
    const packed = deflateRawSync(raw, { level: 6 });
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(fileName.length, 26); local.writeUInt16LE(0, 28);
    localParts.push(local, fileName, packed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(fileName.length, 28);
    central.writeUInt16LE(0, 30); central.writeUInt16LE(0, 32); central.writeUInt16LE(0, 34); central.writeUInt32LE(0, 38); central.writeUInt32LE(offset, 42);
    centralParts.push(central, fileName);
    offset += local.length + fileName.length + packed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function worksheet(sheet) {
  const headers = sheet.columns.map((column) => column.title);
  const lastCell = `${colName(Math.max(1, headers.length))}${Math.max(1, sheet.rows.length + 1)}`;
  const rowXml = (cells, rowNumber, header = false) => `<row r="${rowNumber}">${cells.map((cell, index) => {
    const ref = `${colName(index + 1)}${rowNumber}`;
    if (cell === null || cell === undefined) return `<c r="${ref}"/>`;
    const type = sheet.columns[index]?.type;
    if (!header && typeof cell === "number" && Number.isFinite(cell)) return `<c r="${ref}"${type === "currency" ? ' s="2"' : ""}><v>${cell}</v></c>`;
    if (!header && typeof cell === "boolean") return `<c r="${ref}" t="b"><v>${cell ? 1 : 0}</v></c>`;
    const text = typeof cell === "object" ? JSON.stringify(cell) : String(cell);
    return `<c r="${ref}" t="inlineStr"${header ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
  }).join("")}</row>`;
  const rows = [rowXml(headers, 1, true), ...sheet.rows.map((row, index) => rowXml(sheet.columns.map((column) => row[column.key] ?? null), index + 2))].join("");
  const columnWidths = sheet.columns.map((_, index) => `<col min="${index + 1}" max="${index + 1}" width="24" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columnWidths}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`;
}

const c = (key, title = key, type) => ({ key, title, ...(type ? { type } : {}) });
function sheet(name, columns, rows = []) { return { name, columns, rows }; }
function unavailableSheet(name, columns) { return sheet(name, columns, []); }

try {
  const sheets = await prisma.$transaction(async (tx) => {
    const users = await tx.user.findMany({ select: { id: true, email: true, username: true, name: true, phone: true, role: true, active: true, passwordSetupRequired: true, createdAt: true, updatedAt: true, customer: true, userRoles: { select: { role: { select: { key: true } } } } }, orderBy: { createdAt: "asc" } });
    const products = await tx.product.findMany({ include: { brand: true, category: true }, orderBy: { sku: "asc" } });
    const lots = await tx.stockLot.findMany({ include: { product: { select: { sku: true, name: true } }, costConfirmedBy: { select: { email: true, name: true } } }, orderBy: [{ receivedAt: "asc" }, { id: "asc" }] });
    const allocations = await tx.fifoAllocation.findMany({ include: { stockLot: { select: { lotCode: true, sourceDocumentReference: true, costConfirmedAt: true } }, orderItem: { include: { order: { select: { orderCode: true } } } } }, orderBy: { createdAt: "asc" } });
    const movements = await tx.inventoryMovement.findMany({ include: { product: { select: { sku: true, name: true } }, stockLot: { select: { lotCode: true } } }, orderBy: { createdAt: "asc" } });
    const orders = await tx.order.findMany({ include: { payment: true, user: { select: { email: true } }, customer: { select: { id: true } } }, orderBy: { createdAt: "asc" } });
    const items = await tx.orderItem.findMany({ include: { order: { select: { orderCode: true } }, product: { select: { sku: true } } }, orderBy: { createdAt: "asc" } });
    const histories = await tx.orderStatusHistory.findMany({ include: { order: { select: { orderCode: true } }, actor: { select: { email: true } } }, orderBy: { createdAt: "asc" } });
    const payments = await tx.payment.findMany({ include: { order: { select: { orderCode: true, status: true } } }, orderBy: { createdAt: "asc" } });
    const reconciliations = await tx.paymentReconciliation.findMany({ include: { payment: { include: { order: { select: { orderCode: true } } } }, actor: { select: { email: true } } }, orderBy: { createdAt: "asc" } });
    const cancelRequests = await tx.cancelRequest.findMany({ include: { order: { select: { orderCode: true, status: true } }, reviewer: { select: { email: true } } }, orderBy: { createdAt: "asc" } });
    const returns = await tx.returnRequest.findMany({ include: { order: { select: { orderCode: true, status: true } }, actor: { select: { email: true } } }, orderBy: { createdAt: "asc" } });
    const returnItems = await tx.returnItem.findMany({ include: { returnRequest: { include: { order: { select: { orderCode: true } } } }, orderItem: { select: { sku: true, productName: true } } } });
    const refunds = await tx.refund.findMany({ include: { payment: { include: { order: { select: { orderCode: true } } } }, returnRequest: { select: { id: true } } }, orderBy: { createdAt: "asc" } });
    const tickets = await tx.supportTicket.findMany({ orderBy: { createdAt: "asc" } });
    const auditLogs = await tx.auditLog.findMany({ include: { actor: { select: { email: true } } }, orderBy: { createdAt: "asc" } });

    const accounts = users.map((user) => ({ id: user.id, customerId: user.customer?.id, email: user.email, username: user.username, name: user.name, phone: user.phone, role: user.role, active: user.active, passwordSetupRequired: user.passwordSetupRequired, passwordStatus: user.passwordSetupRequired ? "INITIAL_SETUP_REQUIRED" : "PASSWORD_NOT_EXPORTABLE", assignedRoles: user.userRoles.map((assignment) => assignment.role.key).join(", "), customerProvince: user.customer?.provinceName, customerWard: user.customer?.wardName, customerAddress: user.customer?.streetAddress, createdAt: iso(user.createdAt), updatedAt: iso(user.updatedAt) }));
    const productRows = products.map((p) => ({ id: p.id, sku: p.sku, slug: p.slug, name: p.name, brand: p.brand?.name, category: p.category.name, priceVND: p.price, oldPriceVND: p.oldPrice, sale: p.sale, stock: p.stock, status: p.status, featured: p.featured, soldCount: p.soldCount, dataStatus: p.dataStatus, imageStatus: p.imageStatus, createdAt: iso(p.createdAt), updatedAt: iso(p.updatedAt) }));
    const orderRows = orders.map((o) => ({ id: o.id, orderCode: o.orderCode, customerEmail: o.user?.email ?? null, recipientName: o.recipientName, phone: o.phone, email: o.email, provinceName: o.provinceName, wardName: o.wardName, streetAddress: o.streetAddress, status: o.status, subtotalVND: o.subtotal, shippingFeeVND: o.shippingFee, discountVND: o.discount, totalVND: o.total, shippingRule: o.shippingRule, paymentMethod: o.payment?.method ?? null, paymentStatus: o.payment?.status ?? null, customerNote: o.customerNote, internalNote: o.internalNote, carrier: o.carrier, trackingCode: o.trackingCode, createdAt: iso(o.createdAt), updatedAt: iso(o.updatedAt) }));
    const allocationCostStatus = new Map(allocations.map((allocation) => [allocation.id, isConfirmedLot(allocation.stockLot) ? "CONFIRMED" : "UNCONFIRMED_SAMPLE"]));
    const orderItemCostStatus = (item) => {
      const itemAllocations = allocations.filter((allocation) => allocation.orderItemId === item.id);
      if (!itemAllocations.length) return item.costOfGoods === null ? "NOT_RECORDED" : "UNVERIFIED_NO_FIFO_EVIDENCE";
      return itemAllocations.every((allocation) => isConfirmedLot(allocation.stockLot)) ? "CONFIRMED" : "UNCONFIRMED_SAMPLE";
    };
    const userEmailById = new Map(users.map((user) => [user.id, user.email]));
    const orderItemRows = items.map((i) => ({ id: i.id, orderCode: i.order.orderCode, sku: i.sku, productName: i.productName, quantity: i.quantity, unitPriceVND: i.unitPrice, lineTotalVND: i.lineTotal, costOfGoodsVND: i.costOfGoods, costEvidenceStatus: orderItemCostStatus(i), productDataStatus: i.productDataStatus, imageStatus: i.imageVerificationStatus, createdAt: iso(i.createdAt) }));
    const returnRows = returns.map((r) => ({ id: r.id, orderCode: r.order.orderCode, orderStatus: r.order.status, customerId: r.customerId, reason: r.reason, customerNote: r.customerNote, status: r.status, handledBy: r.actor?.email, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) }));

    const sheets = [
      sheet("Accounts", [c("id"), c("customerId"), c("email"), c("username"), c("name"), c("phone"), c("role"), c("active"), c("passwordSetupRequired"), c("passwordStatus"), c("assignedRoles"), c("customerProvince"), c("customerWard"), c("customerAddress"), c("createdAt"), c("updatedAt")], accounts),
      sheet("Products", [c("id"), c("sku"), c("slug"), c("name"), c("brand"), c("category"), c("priceVND", "priceVND", "currency"), c("oldPriceVND", "oldPriceVND", "currency"), c("sale"), c("stock"), c("status"), c("featured"), c("soldCount"), c("dataStatus"), c("imageStatus"), c("createdAt"), c("updatedAt")], productRows),
      unavailableSheet("PriceHistory", [c("productId"), c("sku"), c("oldPriceVND", "oldPriceVND", "currency"), c("newPriceVND", "newPriceVND", "currency"), c("changedBy"), c("sourceDocument"), c("changedAt")]),
      unavailableSheet("Suppliers", [c("supplierId"), c("name"), c("contact"), c("email"), c("phone"), c("address"), c("status")]),
      unavailableSheet("PurchaseOrders", [c("purchaseOrderId"), c("supplierId"), c("status"), c("orderedAt"), c("receivedAt"), c("totalVND", "totalVND", "currency"), c("sourceDocument")]),
      unavailableSheet("PurchaseOrderItems", [c("purchaseOrderId"), c("sku"), c("quantity"), c("unitCostVND", "unitCostVND", "currency"), c("lineTotalVND", "lineTotalVND", "currency")]),
      sheet("StockLots_FIFO", [c("id"), c("sku"), c("productName"), c("lotCode"), c("quantityReceived"), c("quantityRemaining"), c("unitCostVND", "unitCostVND", "currency"), c("sourceDocumentReference"), c("costConfirmedAt"), c("costConfirmedBy"), c("costStatus"), c("receivedAt"), c("createdAt")], lots.map((l) => ({ id: l.id, sku: l.product.sku, productName: l.product.name, lotCode: l.lotCode, quantityReceived: l.quantityReceived, quantityRemaining: l.quantityRemaining, unitCostVND: l.unitCost, sourceDocumentReference: l.sourceDocumentReference, costConfirmedAt: iso(l.costConfirmedAt), costConfirmedBy: l.costConfirmedBy?.email, costStatus: isConfirmedLot(l) ? "CONFIRMED" : "UNCONFIRMED_SAMPLE", receivedAt: iso(l.receivedAt), createdAt: iso(l.createdAt) }))),
      sheet("FifoAllocations", [c("id"), c("orderCode"), c("sku"), c("lotCode"), c("quantity"), c("unitCostVND", "unitCostVND", "currency"), c("totalCostVND", "totalCostVND", "currency"), c("sourceDocumentReference"), c("costEvidenceStatus"), c("createdAt")], allocations.map((a) => ({ id: a.id, orderCode: a.orderItem.order.orderCode, sku: a.orderItem.sku, lotCode: a.stockLot.lotCode, quantity: a.quantity, unitCostVND: a.unitCost, totalCostVND: a.totalCost, sourceDocumentReference: a.stockLot.sourceDocumentReference, costEvidenceStatus: allocationCostStatus.get(a.id), createdAt: iso(a.createdAt) }))),
      sheet("InventoryMovements", [c("id"), c("sku"), c("productName"), c("lotCode"), c("type"), c("quantity"), c("reason"), c("reference"), c("actorEmail"), c("createdAt")], movements.map((m) => ({ id: m.id, sku: m.product.sku, productName: m.product.name, lotCode: m.stockLot?.lotCode, type: m.type, quantity: m.quantity, reason: m.reason, reference: m.reference, actorEmail: m.actorId ? userEmailById.get(m.actorId) : undefined, createdAt: iso(m.createdAt) }))),
      sheet("Orders", [c("id"), c("orderCode"), c("customerEmail"), c("recipientName"), c("phone"), c("email"), c("provinceName"), c("wardName"), c("streetAddress"), c("status"), c("subtotalVND", "subtotalVND", "currency"), c("shippingFeeVND", "shippingFeeVND", "currency"), c("discountVND", "discountVND", "currency"), c("totalVND", "totalVND", "currency"), c("shippingRule"), c("paymentMethod"), c("paymentStatus"), c("customerNote"), c("internalNote"), c("carrier"), c("trackingCode"), c("createdAt"), c("updatedAt")], orderRows),
      sheet("OrderItems", [c("id"), c("orderCode"), c("sku"), c("productName"), c("quantity"), c("unitPriceVND", "unitPriceVND", "currency"), c("lineTotalVND", "lineTotalVND", "currency"), c("costOfGoodsVND", "costOfGoodsVND", "currency"), c("costEvidenceStatus"), c("productDataStatus"), c("imageStatus"), c("createdAt")], orderItemRows),
      sheet("OrderHistory", [c("id"), c("orderCode"), c("actorEmail"), c("fromStatus"), c("toStatus"), c("note"), c("createdAt")], histories.map((h) => ({ id: h.id, orderCode: h.order.orderCode, actorEmail: h.actor?.email, fromStatus: h.fromStatus, toStatus: h.toStatus, note: h.note, createdAt: iso(h.createdAt) }))),
      sheet("Payments", [c("id"), c("orderCode"), c("method"), c("status"), c("amountVND", "amountVND", "currency"), c("orderStatus"), c("createdAt"), c("updatedAt")], payments.map((p) => ({ id: p.id, orderCode: p.order.orderCode, method: p.method, status: p.status, amountVND: p.amount, orderStatus: p.order.status, createdAt: iso(p.createdAt), updatedAt: iso(p.updatedAt) }))),
      sheet("Reconciliations", [c("id"), c("orderCode"), c("paymentId"), c("actorEmail"), c("reference"), c("note"), c("result"), c("idempotencyKey"), c("createdAt")], reconciliations.map((r) => ({ id: r.id, orderCode: r.payment.order.orderCode, paymentId: r.paymentId, actorEmail: r.actor.email, reference: r.reference, note: r.note, result: r.result, idempotencyKey: r.idempotencyKey, createdAt: iso(r.createdAt) }))),
      sheet("CancelRequests", [c("id"), c("orderCode"), c("orderStatus"), c("customerId"), c("reason"), c("customerNote"), c("status"), c("reviewerEmail"), c("reviewNote"), c("createdAt"), c("updatedAt")], cancelRequests.map((r) => ({ id: r.id, orderCode: r.order.orderCode, orderStatus: r.order.status, customerId: r.customerId, reason: r.reason, customerNote: r.customerNote, status: r.status, reviewerEmail: r.reviewer?.email, reviewNote: r.reviewNote, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) }))),
      sheet("ReturnRequests", [c("id"), c("orderCode"), c("orderStatus"), c("customerId"), c("reason"), c("customerNote"), c("status"), c("handledBy"), c("createdAt"), c("updatedAt")], returnRows),
      sheet("ReturnItems", [c("id"), c("returnRequestId"), c("orderCode"), c("orderItemId"), c("sku"), c("productName"), c("quantity"), c("receivedQuantity"), c("inspectedCondition"), c("restockable")], returnItems.map((r) => ({ id: r.id, returnRequestId: r.returnRequestId, orderCode: r.returnRequest.order.orderCode, orderItemId: r.orderItemId, sku: r.orderItem.sku, productName: r.orderItem.productName, quantity: r.quantity, receivedQuantity: r.receivedQuantity, inspectedCondition: r.inspectedCondition, restockable: r.restockable }))),
      sheet("Refunds", [c("id"), c("orderCode"), c("paymentId"), c("amountVND", "amountVND", "currency"), c("status"), c("approvedById"), c("approvedByEmail"), c("completedAt"), c("idempotencyKey"), c("createdAt")], refunds.map((r) => ({ id: r.id, orderCode: r.payment.order.orderCode, paymentId: r.paymentId, amountVND: r.amount, status: r.status, approvedById: r.approvedById, approvedByEmail: r.approvedById ? userEmailById.get(r.approvedById) : undefined, completedAt: iso(r.completedAt), idempotencyKey: r.idempotencyKey, createdAt: iso(r.createdAt) }))),
      sheet("SupportTickets", [c("id"), c("userId"), c("customerName"), c("email"), c("phone"), c("orderReference"), c("addressText"), c("issue"), c("message"), c("status"), c("staffResponse"), c("createdAt"), c("updatedAt")], tickets.map((t) => ({ id: t.id, userId: t.userId, customerName: t.customerName, email: t.email, phone: t.phone, orderReference: t.orderReference, addressText: t.addressText, issue: t.issue, message: t.message, status: t.status, staffResponse: t.staffResponse, createdAt: iso(t.createdAt), updatedAt: iso(t.updatedAt) }))),
      sheet("AuditLog", [c("id"), c("actorEmail"), c("action"), c("entity"), c("entityId"), c("requestId"), c("details"), c("createdAt")], auditLogs.map((a) => ({ id: a.id, actorEmail: a.actor?.email, action: a.action, entity: a.entity, entityId: a.entityId, requestId: a.requestId, details: a.details, createdAt: iso(a.createdAt) }))),
    ];
    const info = [
      { key: "Database", value: "toyverse" }, { key: "Host", value: `${databaseUrl.hostname}:${databaseUrl.port}` },
      { key: "Encoding", value: "UTF-8 (OOXML XML parts)" }, { key: "Generated at UTC", value: new Date().toISOString() },
      { key: "Credential fields", value: "Plaintext passwords, password hashes, sessions, setup tokens, and token hashes are never exported. PasswordStatus is informational; passwords cannot be recovered from the stored hash." },
      { key: "Passwordless accounts", value: users.filter((user) => user.passwordSetupRequired).length },
      { key: "Sample data warning", value: "SAMPLE_FIXTURE rows are test-only and do not represent real customer activity, receipts, shipments, or transfers" },
      { key: "Unconfirmed FIFO lots", value: lots.filter((lot) => !isConfirmedLot(lot)).length },
      { key: "Confirmed FIFO lots", value: lots.filter((lot) => isConfirmedLot(lot)).length },
      { key: "Historical COGS evidence", value: "OrderItems and FifoAllocations are flagged per row; unconfirmed sample costs are not actual gross profit or confirmed accounting values" },
      { key: "Absent schema groups", value: "PriceHistory, Suppliers, PurchaseOrders, PurchaseOrderItems; sheets are header-only because no corresponding Prisma models exist" },
      { key: "Pre-order data", value: "Not exported" },
      { key: "Orders count", value: orders.length }, { key: "Order subtotal VND", value: sum(orders, "subtotal") },
      { key: "Shipping fees VND", value: sum(orders, "shippingFee") }, { key: "Order total VND", value: sum(orders, "total") },
      { key: "Payment amount VND", value: sum(payments, "amount") }, { key: "Product stock units", value: sum(products, "stock") },
      { key: "FIFO received units", value: sum(lots, "quantityReceived") }, { key: "FIFO remaining units", value: sum(lots, "quantityRemaining") },
      ...sheets.map((item) => ({ key: `Rows · ${item.name}`, value: item.rows.length })),
    ];
    sheets.push(sheet("ExportInfo", [c("key", "Metric"), c("value", "Value")], info));
    return sheets;
  }, { isolationLevel: "RepeatableRead", maxWait: 10000, timeout: 120000 });

  const safeTime = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  const outputPath = resolve(outputDirectory, `toyverse-postgresql-${safeTime}.xlsx`);
  const workbookFiles = [
    { name: "[Content_Types].xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
    { name: "_rels/.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((item, i) => `<sheet name="${xml(item.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029"/></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0 &quot;₫&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14263D"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    ...sheets.map((item, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: worksheet(item) })),
  ];
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(outputPath, makeZip(workbookFiles), { flag: "wx" });
  console.log(JSON.stringify({ outputPath, database: `${databaseUrl.hostname}:${databaseUrl.port}${databaseUrl.pathname}`, encoding: "UTF-8", sheets: sheets.map(({ name, rows }) => ({ name, rowCount: rows.length })), totals: { orderSubtotalVND: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "Order subtotal VND").value, shippingFeeVND: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "Shipping fees VND").value, orderTotalVND: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "Order total VND").value, paymentAmountVND: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "Payment amount VND").value, productStockUnits: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "Product stock units").value, fifoRemainingUnits: sheets.find((item) => item.name === "ExportInfo").rows.find((row) => row.key === "FIFO remaining units").value } }, null, 2));
} finally {
  await prisma.$disconnect();
}
