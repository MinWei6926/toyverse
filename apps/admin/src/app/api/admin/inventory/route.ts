import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "inventory.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem kho." } }, session ? 403 : 401);
  try {
    const [products, lots, movements] = await prisma.$transaction([
      prisma.product.findMany({ select: { id: true, sku: true, name: true, stock: true, status: true, dataStatus: true }, orderBy: { sku: "asc" } }),
      prisma.stockLot.findMany({ include: { product: { select: { sku: true, name: true } } }, orderBy: [{ receivedAt: "asc" }, { lotCode: "asc" }], take: 500 }),
      prisma.inventoryMovement.findMany({ include: { product: { select: { sku: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    ]);
    return jsonNoCors({ products, lots, movements });
  } catch { return jsonNoCors({ error: { code: "INVENTORY_UNAVAILABLE", message: "Chưa thể tải dữ liệu kho." } }, 503); }
}

export async function POST(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const productId = typeof input.productId === "string" ? input.productId : "";
  const quantityChange = input.quantityChange;
  const unitCost = input.unitCost;
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 300) : "";
  const lotCode = typeof input.lotCode === "string" ? input.lotCode.trim().slice(0, 100) : "";
  const sourceDocumentReference = typeof input.sourceDocumentReference === "string" ? input.sourceDocumentReference.trim().slice(0, 160) : "";
  const confirmUnitCost = input.confirmUnitCost === true;
  const key = request.headers.get("Idempotency-Key") ?? "";
  if (!productId || !Number.isInteger(quantityChange) || quantityChange === 0 || Math.abs(Number(quantityChange)) > 100000 || reason.length < 4 || !/^[A-Za-z0-9_-]{12,100}$/.test(key) || (Number(quantityChange) > 0 && (!Number.isInteger(unitCost) || Number(unitCost) < 0 || lotCode.length < 3 || sourceDocumentReference.length < 4 || sourceDocumentReference.toUpperCase().startsWith("SAMPLE-") || !confirmUnitCost))) return jsonNoCors({ error: { code: "INVALID_MOVEMENT", message: "Nhập mã sản phẩm, số lượng, ghi chú; lô nhập cần mã lô, chứng từ thật (không dùng tiền tố SAMPLE-) và xác nhận giá vốn." } }, 422);
  const positive = Number(quantityChange) > 0;
  if (!await hasPermission(session, positive ? "inventory.receive" : "inventory.issue")) return jsonNoCors({ error: { code: "FORBIDDEN", message: "Bạn chưa được cấp quyền nhập hoặc xuất kho." } }, 403);
  try {
    const result = await prisma.$transaction(async (tx) => {
      if (await tx.inventoryMovement.findUnique({ where: { idempotencyKey: key } })) throw new Error("IDEMPOTENT_REPLAY");
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new Error("PRODUCT_NOT_FOUND");
      if (positive) {
        const lot = await tx.stockLot.create({ data: { productId, lotCode, quantityReceived: Number(quantityChange), quantityRemaining: Number(quantityChange), unitCost: Number(unitCost), sourceDocumentReference, costConfirmedAt: new Date(), costConfirmedById: session.id } });
        await tx.product.update({
          where: { id: productId },
          data: {
            stock: { increment: Number(quantityChange) },
            ...(product.status === "OUT_OF_STOCK" ? { status: "IN_STOCK" } : {}),
          },
        });
        const movement = await tx.inventoryMovement.create({ data: { productId, stockLotId: lot.id, type: "RECEIPT", quantity: Number(quantityChange), reason, reference: sourceDocumentReference, actorId: session.id, idempotencyKey: key } });
        await tx.auditLog.create({ data: { actorId: session.id, action: "inventory.receive", entity: "InventoryMovement", entityId: movement.id, requestId: request.headers.get("x-request-id"), details: { productId, quantity: Number(quantityChange), lotCode, unitCost: Number(unitCost), sourceDocumentReference, costConfirmed: true } } });
        return { movement, lot };
      }
      const quantity = Math.abs(Number(quantityChange));
      const updated = await tx.product.updateMany({ where: { id: productId, stock: { gte: quantity } }, data: { stock: { decrement: quantity } } });
      if (updated.count !== 1) throw new Error("INSUFFICIENT_STOCK");
      await tx.product.updateMany({ where: { id: productId, stock: { lte: 0 }, status: "IN_STOCK" }, data: { status: "OUT_OF_STOCK" } });
      const lots = await tx.$queryRaw<Array<{ id: string; quantityRemaining: number }>>`SELECT "id", "quantityRemaining" FROM "StockLot" WHERE "productId" = ${productId} AND "quantityRemaining" > 0 AND "costConfirmedAt" IS NOT NULL AND "sourceDocumentReference" IS NOT NULL AND NOT ("sourceDocumentReference" LIKE 'SAMPLE-%') ORDER BY "receivedAt" ASC, "id" ASC FOR UPDATE`;
      let remaining = quantity;
      const movements = [];
      for (const lot of lots) {
        if (!remaining) break;
        const amount = Math.min(remaining, lot.quantityRemaining);
        const dec = await tx.stockLot.updateMany({ where: { id: lot.id, quantityRemaining: { gte: amount } }, data: { quantityRemaining: { decrement: amount } } });
        if (!dec.count) throw new Error("FIFO_CONFLICT");
        const movement = await tx.inventoryMovement.create({ data: { productId, stockLotId: lot.id, type: "ADJUSTMENT_OUT", quantity: -amount, reason, actorId: session.id, idempotencyKey: `${key}-${lot.id}` } });
        movements.push(movement);
        remaining -= amount;
      }
      if (remaining) throw new Error("FIFO_COST_BASIS_MISSING");
      await tx.auditLog.create({ data: { actorId: session.id, action: "inventory.issue", entity: "InventoryMovement", entityId: movements[0]?.id, requestId: request.headers.get("x-request-id"), details: { productId, quantity: -quantity, reason } } });
      return { movements };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return jsonNoCors(result, 201);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const errors: Record<string, [number, string]> = { IDEMPOTENT_REPLAY: [409, "Yêu cầu này đã được ghi nhận."], PRODUCT_NOT_FOUND: [404, "Không tìm thấy sản phẩm."], INSUFFICIENT_STOCK: [409, "Số tồn hiện tại không đủ."], FIFO_CONFLICT: [409, "Lô tồn vừa thay đổi; hãy tải lại."], FIFO_COST_BASIS_MISSING: [409, "Lô FIFO không đủ; không ghi nhận xuất kho một phần."] };
    if (errors[code]) return jsonNoCors({ error: { code, message: errors[code][1] } }, errors[code][0]);
    return jsonNoCors({ error: { code: "INVENTORY_UPDATE_FAILED", message: "Chưa thể ghi nhận biến động kho." } }, 503);
  }
}
