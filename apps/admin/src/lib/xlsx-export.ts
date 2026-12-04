import "server-only";
import { deflateRawSync } from "node:zlib";
import { prisma } from "./prisma";

interface SheetColumn {
  key: string;
  title: string;
  type?: "currency";
}

interface SheetDefinition {
  name: string;
  columns: SheetColumn[];
  rows: Array<Record<string, unknown>>;
}

export interface WorkbookExportResult {
  buffer: Buffer;
  filename: string;
  summary: {
    sheetCount: number;
    accountCount: number;
    orderCount: number;
    productCount: number;
    confirmedLotsCount: number;
    unconfirmedLotsCount: number;
  };
}

function xmlEscape(value: unknown): string {
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function isConfirmedLot(lot: {
  costConfirmedAt: Date | null;
  sourceDocumentReference: string | null;
}): boolean {
  return Boolean(
    lot.costConfirmedAt &&
      lot.sourceDocumentReference &&
      !String(lot.sourceDocumentReference).toUpperCase().startsWith("SAMPLE-"),
  );
}

function columnLetters(number: number): string {
  let n = number;
  let value = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    value = String.fromCharCode(65 + rem) + value;
    n = Math.floor((n - 1) / 26);
  }
  return value;
}

function toIso(date: Date | null | undefined): string | null {
  return date instanceof Date ? date.toISOString() : null;
}

function sumField(rows: Array<Record<string, unknown>>, key: string): number {
  return rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const { name, content } of files) {
    const fileName = Buffer.from(name, "utf8");
    const raw = Buffer.from(content, "utf8");
    const packed = deflateRawSync(raw, { level: 6 });
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, fileName, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, fileName);

    offset += local.length + fileName.length + packed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function buildWorksheetXml(sheet: SheetDefinition): string {
  const headers = sheet.columns.map((column) => column.title);
  const lastCell = `${columnLetters(Math.max(1, headers.length))}${Math.max(1, sheet.rows.length + 1)}`;

  const rowXml = (cells: unknown[], rowNumber: number, header = false) =>
    `<row r="${rowNumber}">${cells
      .map((cell, index) => {
        const ref = `${columnLetters(index + 1)}${rowNumber}`;
        if (cell === null || cell === undefined) return `<c r="${ref}"/>`;
        const type = sheet.columns[index]?.type;
        if (!header && typeof cell === "number" && Number.isFinite(cell)) {
          return `<c r="${ref}"${type === "currency" ? ' s="2"' : ""}><v>${cell}</v></c>`;
        }
        if (!header && typeof cell === "boolean") {
          return `<c r="${ref}" t="b"><v>${cell ? 1 : 0}</v></c>`;
        }
        const text = typeof cell === "object" ? JSON.stringify(cell) : String(cell);
        return `<c r="${ref}" t="inlineStr"${header ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
      })
      .join("")}</row>`;

  const rows = [
    rowXml(headers, 1, true),
    ...sheet.rows.map((row, index) =>
      rowXml(
        sheet.columns.map((column) => row[column.key] ?? null),
        index + 2,
      ),
    ),
  ].join("");

  const columnWidths = sheet.columns
    .map((_, index) => `<col min="${index + 1}" max="${index + 1}" width="24" customWidth="1"/>`)
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columnWidths}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`;
}

function col(key: string, title = key, type?: "currency"): SheetColumn {
  return type ? { key, title, type } : { key, title };
}

function makeSheet(name: string, columns: SheetColumn[], rows: Array<Record<string, unknown>> = []): SheetDefinition {
  return { name, columns, rows };
}

function sanitizeDatabaseLabel(): { database: string; environment: string } {
  const raw = process.env.DATABASE_URL;
  if (!raw) return { database: "toyverse", environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown" };
  try {
    const parsed = new URL(raw);
    const database = parsed.pathname.replace(/^\/+/, "") || "toyverse";
    return {
      database,
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "local",
    };
  } catch {
    return { database: "toyverse", environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown" };
  }
}

export async function buildToyverseWorkbookBuffer(): Promise<WorkbookExportResult> {
  const snapshot = await prisma.$transaction(
    async (tx) => {
      const users = await tx.user.findMany({
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          phone: true,
          role: true,
          active: true,
          passwordSetupRequired: true,
          createdAt: true,
          updatedAt: true,
          customer: true,
          userRoles: { select: { role: { select: { key: true } } } },
        },
        orderBy: { createdAt: "asc" },
      });
      const products = await tx.product.findMany({
        include: { brand: true, category: true },
        orderBy: { sku: "asc" },
      });
      const lots = await tx.stockLot.findMany({
        include: {
          product: { select: { sku: true, name: true } },
          costConfirmedBy: { select: { email: true, name: true } },
        },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      });
      const allocations = await tx.fifoAllocation.findMany({
        include: {
          stockLot: { select: { lotCode: true, sourceDocumentReference: true, costConfirmedAt: true } },
          orderItem: { include: { order: { select: { orderCode: true } } } },
        },
        orderBy: { createdAt: "asc" },
      });
      const movements = await tx.inventoryMovement.findMany({
        include: {
          product: { select: { sku: true, name: true } },
          stockLot: { select: { lotCode: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const orders = await tx.order.findMany({
        include: {
          payment: true,
          user: { select: { email: true } },
          customer: { select: { id: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const items = await tx.orderItem.findMany({
        include: {
          order: { select: { orderCode: true } },
          product: { select: { sku: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const histories = await tx.orderStatusHistory.findMany({
        include: {
          order: { select: { orderCode: true } },
          actor: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const payments = await tx.payment.findMany({
        include: { order: { select: { orderCode: true, status: true } } },
        orderBy: { createdAt: "asc" },
      });
      const reconciliations = await tx.paymentReconciliation.findMany({
        include: {
          payment: { include: { order: { select: { orderCode: true } } } },
          actor: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const cancelRequests = await tx.cancelRequest.findMany({
        include: {
          order: { select: { orderCode: true, status: true } },
          reviewer: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const returns = await tx.returnRequest.findMany({
        include: {
          order: { select: { orderCode: true, status: true } },
          actor: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const returnItems = await tx.returnItem.findMany({
        include: {
          returnRequest: { include: { order: { select: { orderCode: true } } } },
          orderItem: { select: { sku: true, productName: true } },
        },
      });
      const refunds = await tx.refund.findMany({
        include: {
          payment: { include: { order: { select: { orderCode: true } } } },
          returnRequest: { select: { id: true } },
        },
        orderBy: { createdAt: "asc" },
      });
      const tickets = await tx.supportTicket.findMany({ orderBy: { createdAt: "asc" } });
      const auditLogs = await tx.auditLog.findMany({
        include: { actor: { select: { email: true } } },
        orderBy: { createdAt: "asc" },
      });

      const accounts = users.map((user) => ({
        id: user.id,
        customerId: user.customer?.id ?? null,
        email: user.email,
        username: user.username,
        name: user.name,
        phone: user.phone,
        role: user.role,
        active: user.active,
        passwordSetupRequired: user.passwordSetupRequired,
        passwordStatus: user.passwordSetupRequired ? "INITIAL_SETUP_REQUIRED" : "PASSWORD_NOT_EXPORTABLE",
        assignedRoles: user.userRoles.map((assignment) => assignment.role.key).join(", "),
        customerProvince: user.customer?.provinceName ?? null,
        customerWard: user.customer?.wardName ?? null,
        customerAddress: user.customer?.streetAddress ?? null,
        createdAt: toIso(user.createdAt),
        updatedAt: toIso(user.updatedAt),
      }));

      const productRows = products.map((p) => ({
        id: p.id,
        sku: p.sku,
        slug: p.slug,
        name: p.name,
        brand: p.brand?.name ?? null,
        category: p.category.name,
        priceVND: p.price,
        oldPriceVND: p.oldPrice,
        sale: p.sale,
        stock: p.stock,
        status: p.status,
        featured: p.featured,
        soldCount: p.soldCount,
        dataStatus: p.dataStatus,
        imageStatus: p.imageStatus,
        createdAt: toIso(p.createdAt),
        updatedAt: toIso(p.updatedAt),
      }));

      const orderRows = orders.map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        customerEmail: o.user?.email ?? null,
        recipientName: o.recipientName,
        phone: o.phone,
        email: o.email,
        provinceName: o.provinceName,
        wardName: o.wardName,
        streetAddress: o.streetAddress,
        status: o.status,
        subtotalVND: o.subtotal,
        shippingFeeVND: o.shippingFee,
        discountVND: o.discount,
        totalVND: o.total,
        shippingRule: o.shippingRule,
        paymentMethod: o.payment?.method ?? null,
        paymentStatus: o.payment?.status ?? null,
        customerNote: o.customerNote,
        internalNote: o.internalNote,
        carrier: o.carrier,
        trackingCode: o.trackingCode,
        createdAt: toIso(o.createdAt),
        updatedAt: toIso(o.updatedAt),
      }));

      const allocationCostStatus = new Map(
        allocations.map((allocation) => [
          allocation.id,
          isConfirmedLot(allocation.stockLot) ? "CONFIRMED" : "UNCONFIRMED_SAMPLE",
        ]),
      );

      const orderItemCostStatus = (item: { id: string; costOfGoods: number | null }) => {
        const itemAllocations = allocations.filter((allocation) => allocation.orderItemId === item.id);
        if (!itemAllocations.length) return item.costOfGoods === null ? "NOT_RECORDED" : "UNVERIFIED_NO_FIFO_EVIDENCE";
        return itemAllocations.every((allocation) => isConfirmedLot(allocation.stockLot))
          ? "CONFIRMED"
          : "UNCONFIRMED_SAMPLE";
      };

      const userEmailById = new Map(users.map((user) => [user.id, user.email]));

      const orderItemRows = items.map((i) => ({
        id: i.id,
        orderCode: i.order.orderCode,
        sku: i.sku,
        productName: i.productName,
        quantity: i.quantity,
        unitPriceVND: i.unitPrice,
        lineTotalVND: i.lineTotal,
        costOfGoodsVND: i.costOfGoods,
        costEvidenceStatus: orderItemCostStatus(i),
        productDataStatus: i.productDataStatus,
        imageStatus: i.imageVerificationStatus,
        createdAt: toIso(i.createdAt),
      }));

      const returnRows = returns.map((r) => ({
        id: r.id,
        orderCode: r.order.orderCode,
        orderStatus: r.order.status,
        customerId: r.customerId,
        reason: r.reason,
        customerNote: r.customerNote,
        status: r.status,
        handledBy: r.actor?.email ?? null,
        createdAt: toIso(r.createdAt),
        updatedAt: toIso(r.updatedAt),
      }));

      const confirmedLotsCount = lots.filter((lot) => isConfirmedLot(lot)).length;
      const unconfirmedLotsCount = lots.length - confirmedLotsCount;

      const sheets: SheetDefinition[] = [
        makeSheet(
          "Accounts",
          [
            col("id"),
            col("customerId"),
            col("email"),
            col("username"),
            col("name"),
            col("phone"),
            col("role"),
            col("active"),
            col("passwordSetupRequired"),
            col("passwordStatus"),
            col("assignedRoles"),
            col("customerProvince"),
            col("customerWard"),
            col("customerAddress"),
            col("createdAt"),
            col("updatedAt"),
          ],
          accounts,
        ),
        makeSheet(
          "Products",
          [
            col("id"),
            col("sku"),
            col("slug"),
            col("name"),
            col("brand"),
            col("category"),
            col("priceVND", "priceVND", "currency"),
            col("oldPriceVND", "oldPriceVND", "currency"),
            col("sale"),
            col("stock"),
            col("status"),
            col("featured"),
            col("soldCount"),
            col("dataStatus"),
            col("imageStatus"),
            col("createdAt"),
            col("updatedAt"),
          ],
          productRows,
        ),
        makeSheet("PriceHistory", [
          col("productId"),
          col("sku"),
          col("oldPriceVND", "oldPriceVND", "currency"),
          col("newPriceVND", "newPriceVND", "currency"),
          col("changedBy"),
          col("sourceDocument"),
          col("changedAt"),
        ]),
        makeSheet("Suppliers", [
          col("supplierId"),
          col("name"),
          col("contact"),
          col("email"),
          col("phone"),
          col("address"),
          col("status"),
        ]),
        makeSheet("PurchaseOrders", [
          col("purchaseOrderId"),
          col("supplierId"),
          col("status"),
          col("orderedAt"),
          col("receivedAt"),
          col("totalVND", "totalVND", "currency"),
          col("sourceDocument"),
        ]),
        makeSheet("PurchaseOrderItems", [
          col("purchaseOrderId"),
          col("sku"),
          col("quantity"),
          col("unitCostVND", "unitCostVND", "currency"),
          col("lineTotalVND", "lineTotalVND", "currency"),
        ]),
        makeSheet(
          "StockLots_FIFO",
          [
            col("id"),
            col("sku"),
            col("productName"),
            col("lotCode"),
            col("quantityReceived"),
            col("quantityRemaining"),
            col("unitCostVND", "unitCostVND", "currency"),
            col("sourceDocumentReference"),
            col("costConfirmedAt"),
            col("costConfirmedBy"),
            col("costStatus"),
            col("receivedAt"),
            col("createdAt"),
          ],
          lots.map((l) => ({
            id: l.id,
            sku: l.product.sku,
            productName: l.product.name,
            lotCode: l.lotCode,
            quantityReceived: l.quantityReceived,
            quantityRemaining: l.quantityRemaining,
            unitCostVND: l.unitCost,
            sourceDocumentReference: l.sourceDocumentReference,
            costConfirmedAt: toIso(l.costConfirmedAt),
            costConfirmedBy: l.costConfirmedBy?.email ?? null,
            costStatus: isConfirmedLot(l) ? "CONFIRMED" : "UNCONFIRMED_SAMPLE",
            receivedAt: toIso(l.receivedAt),
            createdAt: toIso(l.createdAt),
          })),
        ),
        makeSheet(
          "FifoAllocations",
          [
            col("id"),
            col("orderCode"),
            col("sku"),
            col("lotCode"),
            col("quantity"),
            col("unitCostVND", "unitCostVND", "currency"),
            col("totalCostVND", "totalCostVND", "currency"),
            col("sourceDocumentReference"),
            col("costEvidenceStatus"),
            col("createdAt"),
          ],
          allocations.map((a) => ({
            id: a.id,
            orderCode: a.orderItem.order.orderCode,
            sku: a.orderItem.sku,
            lotCode: a.stockLot.lotCode,
            quantity: a.quantity,
            unitCostVND: a.unitCost,
            totalCostVND: a.totalCost,
            sourceDocumentReference: a.stockLot.sourceDocumentReference,
            costEvidenceStatus: allocationCostStatus.get(a.id) ?? "UNCONFIRMED_SAMPLE",
            createdAt: toIso(a.createdAt),
          })),
        ),
        makeSheet(
          "InventoryMovements",
          [
            col("id"),
            col("sku"),
            col("productName"),
            col("lotCode"),
            col("type"),
            col("quantity"),
            col("reason"),
            col("reference"),
            col("actorEmail"),
            col("createdAt"),
          ],
          movements.map((m) => ({
            id: m.id,
            sku: m.product.sku,
            productName: m.product.name,
            lotCode: m.stockLot?.lotCode ?? null,
            type: m.type,
            quantity: m.quantity,
            reason: m.reason,
            reference: m.reference,
            actorEmail: m.actorId ? (userEmailById.get(m.actorId) ?? null) : null,
            createdAt: toIso(m.createdAt),
          })),
        ),
        makeSheet(
          "Orders",
          [
            col("id"),
            col("orderCode"),
            col("customerEmail"),
            col("recipientName"),
            col("phone"),
            col("email"),
            col("provinceName"),
            col("wardName"),
            col("streetAddress"),
            col("status"),
            col("subtotalVND", "subtotalVND", "currency"),
            col("shippingFeeVND", "shippingFeeVND", "currency"),
            col("discountVND", "discountVND", "currency"),
            col("totalVND", "totalVND", "currency"),
            col("shippingRule"),
            col("paymentMethod"),
            col("paymentStatus"),
            col("customerNote"),
            col("internalNote"),
            col("carrier"),
            col("trackingCode"),
            col("createdAt"),
            col("updatedAt"),
          ],
          orderRows,
        ),
        makeSheet(
          "OrderItems",
          [
            col("id"),
            col("orderCode"),
            col("sku"),
            col("productName"),
            col("quantity"),
            col("unitPriceVND", "unitPriceVND", "currency"),
            col("lineTotalVND", "lineTotalVND", "currency"),
            col("costOfGoodsVND", "costOfGoodsVND", "currency"),
            col("costEvidenceStatus"),
            col("productDataStatus"),
            col("imageStatus"),
            col("createdAt"),
          ],
          orderItemRows,
        ),
        makeSheet(
          "OrderHistory",
          [
            col("id"),
            col("orderCode"),
            col("actorEmail"),
            col("fromStatus"),
            col("toStatus"),
            col("note"),
            col("createdAt"),
          ],
          histories.map((h) => ({
            id: h.id,
            orderCode: h.order.orderCode,
            actorEmail: h.actor?.email ?? null,
            fromStatus: h.fromStatus,
            toStatus: h.toStatus,
            note: h.note,
            createdAt: toIso(h.createdAt),
          })),
        ),
        makeSheet(
          "Payments",
          [
            col("id"),
            col("orderCode"),
            col("method"),
            col("status"),
            col("amountVND", "amountVND", "currency"),
            col("orderStatus"),
            col("createdAt"),
            col("updatedAt"),
          ],
          payments.map((p) => ({
            id: p.id,
            orderCode: p.order.orderCode,
            method: p.method,
            status: p.status,
            amountVND: p.amount,
            orderStatus: p.order.status,
            createdAt: toIso(p.createdAt),
            updatedAt: toIso(p.updatedAt),
          })),
        ),
        makeSheet(
          "Reconciliations",
          [
            col("id"),
            col("orderCode"),
            col("paymentId"),
            col("actorEmail"),
            col("reference"),
            col("note"),
            col("result"),
            col("idempotencyKey"),
            col("createdAt"),
          ],
          reconciliations.map((r) => ({
            id: r.id,
            orderCode: r.payment.order.orderCode,
            paymentId: r.paymentId,
            actorEmail: r.actor.email,
            reference: r.reference,
            note: r.note,
            result: r.result,
            idempotencyKey: r.idempotencyKey,
            createdAt: toIso(r.createdAt),
          })),
        ),
        makeSheet(
          "CancelRequests",
          [
            col("id"),
            col("orderCode"),
            col("orderStatus"),
            col("customerId"),
            col("reason"),
            col("customerNote"),
            col("status"),
            col("reviewerEmail"),
            col("reviewNote"),
            col("createdAt"),
            col("updatedAt"),
          ],
          cancelRequests.map((r) => ({
            id: r.id,
            orderCode: r.order.orderCode,
            orderStatus: r.order.status,
            customerId: r.customerId,
            reason: r.reason,
            customerNote: r.customerNote,
            status: r.status,
            reviewerEmail: r.reviewer?.email ?? null,
            reviewNote: r.reviewNote,
            createdAt: toIso(r.createdAt),
            updatedAt: toIso(r.updatedAt),
          })),
        ),
        makeSheet(
          "ReturnRequests",
          [
            col("id"),
            col("orderCode"),
            col("orderStatus"),
            col("customerId"),
            col("reason"),
            col("customerNote"),
            col("status"),
            col("handledBy"),
            col("createdAt"),
            col("updatedAt"),
          ],
          returnRows,
        ),
        makeSheet(
          "ReturnItems",
          [
            col("id"),
            col("returnRequestId"),
            col("orderCode"),
            col("orderItemId"),
            col("sku"),
            col("productName"),
            col("quantity"),
            col("receivedQuantity"),
            col("inspectedCondition"),
            col("restockable"),
          ],
          returnItems.map((r) => ({
            id: r.id,
            returnRequestId: r.returnRequestId,
            orderCode: r.returnRequest.order.orderCode,
            orderItemId: r.orderItemId,
            sku: r.orderItem.sku,
            productName: r.orderItem.productName,
            quantity: r.quantity,
            receivedQuantity: r.receivedQuantity,
            inspectedCondition: r.inspectedCondition,
            restockable: r.restockable,
          })),
        ),
        makeSheet(
          "Refunds",
          [
            col("id"),
            col("orderCode"),
            col("paymentId"),
            col("amountVND", "amountVND", "currency"),
            col("status"),
            col("approvedById"),
            col("approvedByEmail"),
            col("completedAt"),
            col("idempotencyKey"),
            col("createdAt"),
          ],
          refunds.map((r) => ({
            id: r.id,
            orderCode: r.payment.order.orderCode,
            paymentId: r.paymentId,
            amountVND: r.amount,
            status: r.status,
            approvedById: r.approvedById,
            approvedByEmail: r.approvedById ? (userEmailById.get(r.approvedById) ?? null) : null,
            completedAt: toIso(r.completedAt),
            idempotencyKey: r.idempotencyKey,
            createdAt: toIso(r.createdAt),
          })),
        ),
        makeSheet(
          "SupportTickets",
          [
            col("id"),
            col("userId"),
            col("customerName"),
            col("email"),
            col("phone"),
            col("orderReference"),
            col("addressText"),
            col("issue"),
            col("message"),
            col("status"),
            col("staffResponse"),
            col("createdAt"),
            col("updatedAt"),
          ],
          tickets.map((t) => ({
            id: t.id,
            userId: t.userId,
            customerName: t.customerName,
            email: t.email,
            phone: t.phone,
            orderReference: t.orderReference,
            addressText: t.addressText,
            issue: t.issue,
            message: t.message,
            status: t.status,
            staffResponse: t.staffResponse,
            createdAt: toIso(t.createdAt),
            updatedAt: toIso(t.updatedAt),
          })),
        ),
        makeSheet(
          "AuditLog",
          [
            col("id"),
            col("actorEmail"),
            col("action"),
            col("entity"),
            col("entityId"),
            col("requestId"),
            col("details"),
            col("createdAt"),
          ],
          auditLogs.map((a) => ({
            id: a.id,
            actorEmail: a.actor?.email ?? null,
            action: a.action,
            entity: a.entity,
            entityId: a.entityId,
            requestId: a.requestId,
            details: a.details,
            createdAt: toIso(a.createdAt),
          })),
        ),
      ];

      const dbMeta = sanitizeDatabaseLabel();
      const infoRows: Array<Record<string, unknown>> = [
        { key: "Database", value: dbMeta.database },
        { key: "Environment", value: dbMeta.environment },
        { key: "Export mode", value: "In-memory HTTP stream (serverless-safe, no local disk write)" },
        { key: "Encoding", value: "UTF-8 (OOXML XML parts)" },
        { key: "Generated at UTC", value: new Date().toISOString() },
        {
          key: "Credential fields",
          value:
            "Plaintext passwords, password hashes, sessions, setup tokens, and token hashes are never exported. PasswordStatus is informational; passwords cannot be recovered from the stored hash.",
        },
        { key: "Passwordless accounts", value: users.filter((user) => user.passwordSetupRequired).length },
        {
          key: "Sample data warning",
          value: "SAMPLE_FIXTURE rows are test-only and do not represent real customer activity, receipts, shipments, or transfers",
        },
        { key: "Unconfirmed FIFO lots", value: unconfirmedLotsCount },
        { key: "Confirmed FIFO lots", value: confirmedLotsCount },
        {
          key: "Historical COGS evidence",
          value:
            "OrderItems and FifoAllocations are flagged per row; unconfirmed sample costs are not actual gross profit or confirmed accounting values",
        },
        {
          key: "Absent schema groups",
          value:
            "PriceHistory, Suppliers, PurchaseOrders, PurchaseOrderItems; sheets are header-only because no corresponding Prisma models exist",
        },
        { key: "Pre-order data", value: "Not exported" },
        { key: "Orders count", value: orders.length },
        { key: "Order subtotal VND", value: sumField(orders as unknown as Array<Record<string, unknown>>, "subtotal") },
        { key: "Shipping fees VND", value: sumField(orders as unknown as Array<Record<string, unknown>>, "shippingFee") },
        { key: "Order total VND", value: sumField(orders as unknown as Array<Record<string, unknown>>, "total") },
        { key: "Payment amount VND", value: sumField(payments as unknown as Array<Record<string, unknown>>, "amount") },
        { key: "Product stock units", value: sumField(products as unknown as Array<Record<string, unknown>>, "stock") },
        { key: "FIFO received units", value: sumField(lots as unknown as Array<Record<string, unknown>>, "quantityReceived") },
        { key: "FIFO remaining units", value: sumField(lots as unknown as Array<Record<string, unknown>>, "quantityRemaining") },
        ...sheets.map((item) => ({ key: `Rows · ${item.name}`, value: item.rows.length })),
      ];

      sheets.push(makeSheet("ExportInfo", [col("key", "Metric"), col("value", "Value")], infoRows));

      return {
        sheets,
        summary: {
          sheetCount: sheets.length,
          accountCount: users.length,
          orderCount: orders.length,
          productCount: products.length,
          confirmedLotsCount,
          unconfirmedLotsCount,
        },
      };
    },
    { isolationLevel: "RepeatableRead", maxWait: 10_000, timeout: 55_000 },
  );

  const { sheets, summary } = snapshot;
  const safeTime = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  const filename = `toyverse-postgresql-${safeTime}.xlsx`;

  const workbookFiles = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((item, i) => `<sheet name="${xmlEscape(item.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029"/></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: "xl/styles.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0 &quot;₫&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14263D"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    },
    ...sheets.map((item, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(item),
    })),
  ];

  return {
    buffer: makeZip(workbookFiles),
    filename,
    summary,
  };
}
