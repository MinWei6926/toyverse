import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "support.read")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền xem yêu cầu hỗ trợ." } }, session ? 403 : 401);
  try { return jsonNoCors({ tickets: await prisma.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) }); }
  catch { return jsonNoCors({ error: { code: "SUPPORT_UNAVAILABLE", message: "Chưa thể tải yêu cầu hỗ trợ." } }, 503); }
}

export async function PATCH(request: Request) {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!await hasPermission(session, "support.respond")) return jsonNoCors({ error: { code: session ? "FORBIDDEN" : "UNAUTHENTICATED", message: "Bạn chưa được cấp quyền phản hồi yêu cầu." } }, session ? 403 : 401);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonNoCors({ error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const id = typeof body.id === "string" ? body.id : "";
  const status = body.status;
  const staffResponse = typeof body.staffResponse === "string" ? body.staffResponse.trim() : "";
  if (!id || !["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(String(status)) || staffResponse.length > 3000) return jsonNoCors({ error: { code: "INVALID_SUPPORT_UPDATE", message: "Trạng thái hoặc phản hồi không hợp lệ." } }, 422);
  const nextStatus = String(status) as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  try {
    const ticket = await prisma.supportTicket.update({ where: { id }, data: { status: nextStatus, ...(staffResponse ? { staffResponse } : {}) } });
    await prisma.auditLog.create({ data: { actorId: session!.id, action: "support.ticket.update", entity: "SupportTicket", entityId: id, details: { status: nextStatus, hasResponse: !!staffResponse } } });
    return jsonNoCors({ ticket });
  } catch { return jsonNoCors({ error: { code: "SUPPORT_TICKET_UPDATE_FAILED", message: "Không tìm thấy hoặc chưa thể cập nhật yêu cầu." } }, 404); }
}
