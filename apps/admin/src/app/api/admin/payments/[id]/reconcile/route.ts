import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../../lib/auth";
import { jsonNoCors } from "../../../../../../lib/cors";
import { prisma } from "../../../../../../lib/prisma";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "payments.reconcile")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền đối soát." } }, session ? 403 : 401);
  const { id } = await context.params;
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const result = input.result;
  const reference = typeof input.reference === "string" ? input.reference.trim().slice(0, 120) : "";
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(idempotencyKey) || !["PAID", "FAILED"].includes(String(result)) || note.length < 4) return jsonNoCors({ error: { code: "INVALID_RECONCILIATION", message: "Chọn kết quả đối soát và ghi chú căn cứ (tối thiểu 4 ký tự)." } }, 422);
  try {
    const payment = await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id }, include: { order: true } });
      if (!current) throw new Error("PAYMENT_NOT_FOUND");
      if (current.status !== "PENDING") throw new Error("PAYMENT_ALREADY_RESOLVED");
      const updated = await tx.payment.updateMany({ where: { id, status: "PENDING" }, data: { status: result as "PAID" | "FAILED" } });
      if (updated.count !== 1) throw new Error("PAYMENT_ALREADY_RESOLVED");
      await tx.paymentReconciliation.create({ data: { paymentId: id, actorId: session!.id, result: result as "PAID" | "FAILED", reference: reference || null, note, idempotencyKey } });
      await tx.auditLog.create({ data: { actorId: session!.id, action: "payment.reconcile", entity: "Payment", entityId: id, requestId: request.headers.get("x-request-id"), details: { result: String(result), method: current.method, reference: reference || null, note } } });
      return tx.payment.findUnique({ where: { id }, include: { order: { select: { orderCode: true } } } });
    }, { isolationLevel: "Serializable" });
    return jsonNoCors({ payment });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "PAYMENT_NOT_FOUND") return jsonNoCors({ error: { code: message, message: "Không tìm thấy thanh toán." } }, 404);
    if (message === "PAYMENT_ALREADY_RESOLVED") return jsonNoCors({ error: { code: message, message: "Thanh toán đã được xử lý; không thể đối soát lần nữa." } }, 409);
    return jsonNoCors({ error: { code: "RECONCILIATION_FAILED", message: "Chưa thể lưu kết quả đối soát." } }, 503);
  }
}
