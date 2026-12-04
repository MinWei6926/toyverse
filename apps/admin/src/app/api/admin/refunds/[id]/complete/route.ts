import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../../../lib/auth";
import { jsonNoCors } from "../../../../../../lib/cors";
import { prisma } from "../../../../../../lib/prisma";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "refunds.mark_completed")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xác nhận hoàn tiền." } }, session ? 403 : 401);
  const { id } = await context.params;
  const key = request.headers.get("Idempotency-Key") ?? "";
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(key)) return jsonNoCors({ error: { code: "IDEMPOTENCY_REQUIRED", message: "Cần mã thao tác chống gửi lặp." } }, 422);
  try {
    const refund = await prisma.$transaction(async (tx) => {
      const row = await tx.refund.findUnique({ where: { id }, include: { payment: true, returnRequest: true } });
      if (!row) throw new Error("REFUND_NOT_FOUND");
      if (row.status !== "PENDING") throw new Error("REFUND_ALREADY_COMPLETED");
      const result = await tx.refund.updateMany({ where: { id, status: "PENDING" }, data: { status: "COMPLETED", completedAt: new Date() } });
      if (!result.count) throw new Error("REFUND_ALREADY_COMPLETED");
      const completedTotal = await tx.refund.aggregate({ where: { paymentId: row.paymentId, status: "COMPLETED" }, _sum: { amount: true } });
      if ((completedTotal._sum.amount ?? 0) >= row.payment.amount) await tx.payment.update({ where: { id: row.paymentId }, data: { status: "REFUNDED" } });
      await tx.returnRequest.update({ where: { id: row.returnRequestId }, data: { status: "REFUNDED", actorId: session!.id } });
      await tx.auditLog.create({ data: { actorId: session!.id, action: "refund.complete", entity: "Refund", entityId: id, requestId: request.headers.get("x-request-id"), details: { amount: row.amount, referenceKey: key } } });
      return tx.refund.findUnique({ where: { id } });
    }, { isolationLevel: "Serializable" });
    return jsonNoCors({ refund });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "REFUND_NOT_FOUND") return jsonNoCors({ error: { code, message: "Không tìm thấy khoản hoàn." } }, 404);
    if (code === "REFUND_ALREADY_COMPLETED") return jsonNoCors({ error: { code, message: "Khoản hoàn đã được ghi nhận." } }, 409);
    return jsonNoCors({ error: { code: "REFUND_COMPLETE_FAILED", message: "Chưa thể cập nhật trạng thái hoàn." } }, 503);
  }
}
