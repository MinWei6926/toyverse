import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../lib/auth";
import { jsonNoCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

export async function POST(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "inventory.receive")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền nhập tồn đầu kỳ." } }, session ? 403 : 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const productId = typeof input.productId === "string" ? input.productId : "";
  const quantity = input.quantity;
  const unitCost = input.unitCost;
  const lotCode = typeof input.lotCode === "string" ? input.lotCode.trim() : "";
  const evidence = typeof input.evidence === "string" ? input.evidence.trim().slice(0, 300) : "";
  const confirmUnitCost = input.confirmUnitCost === true;
  const key = request.headers.get("Idempotency-Key") ?? "";
  if (!productId || !Number.isInteger(quantity) || Number(quantity) < 1 || !Number.isInteger(unitCost) || Number(unitCost) < 0 || lotCode.length < 3 || evidence.length < 4 || evidence.toUpperCase().startsWith("SAMPLE-") || !confirmUnitCost || !/^[A-Za-z0-9_-]{12,100}$/.test(key)) return jsonNoCors({ error: { code: "INVALID_OPENING_LOT", message: "Cần số lượng, giá vốn, mã lô, chứng từ thật (không dùng tiền tố SAMPLE-) và xác nhận giá vốn thực tế." } }, 422);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new Error("PRODUCT_NOT_FOUND");
      if (product.stock !== quantity) throw new Error("QUANTITY_MISMATCH");
      if (await tx.stockLot.count({ where: { productId } })) throw new Error("LOTS_ALREADY_EXIST");
      const lot = await tx.stockLot.create({ data: { productId, lotCode, quantityReceived: Number(quantity), quantityRemaining: Number(quantity), unitCost: Number(unitCost), sourceDocumentReference: evidence, costConfirmedAt: new Date(), costConfirmedById: session!.id } });
      const movement = await tx.inventoryMovement.create({ data: { productId, stockLotId: lot.id, type: "OPENING", quantity: Number(quantity), reason: evidence, reference: evidence, actorId: session!.id, idempotencyKey: key } });
      await tx.auditLog.create({ data: { actorId: session!.id, action: "inventory.opening_lot", entity: "StockLot", entityId: lot.id, requestId: request.headers.get("x-request-id"), details: { productId, quantity: Number(quantity), lotCode, unitCost: Number(unitCost), sourceDocumentReference: evidence, costConfirmed: true } } });
      return { lot, movement };
    }, { isolationLevel: "Serializable" });
    return jsonNoCors(result, 201);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "PRODUCT_NOT_FOUND") return jsonNoCors({ error: { code, message: "Không tìm thấy sản phẩm." } }, 404);
    if (code === "QUANTITY_MISMATCH") return jsonNoCors({ error: { code, message: "Số lượng nhập đầu kỳ phải khớp tồn đang hiển thị." } }, 409);
    if (code === "LOTS_ALREADY_EXIST") return jsonNoCors({ error: { code, message: "Sản phẩm đã có lô; hãy dùng thao tác nhập bổ sung." } }, 409);
    return jsonNoCors({ error: { code: "OPENING_LOT_FAILED", message: "Chưa thể tạo lô đầu kỳ." } }, 503);
  }
}
