import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, findSession } from "../../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";
export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }
export async function GET(request: Request) {
  try {
    const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
    const session = await findSession(token, "CUSTOMER");
    return session ? jsonWithCors(request, { user: { id: session.id, name: session.name, email: session.email, username: session.username, phone: session.phone, role: "CUSTOMER", address: session.customer } })
      : jsonWithCors(request, { error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập." } }, 401);
  } catch { return jsonWithCors(request, { error: { code: "SESSION_UNAVAILABLE", message: "Chưa thể kiểm tra phiên đăng nhập." } }, 503); }
}

export async function PATCH(request: Request) {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  const session = await findSession(token, "CUSTOMER");
  if (!session) return jsonWithCors(request, { error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập." } }, 401);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return jsonWithCors(request, { error: { code: "INVALID_JSON", message: "Nội dung không hợp lệ." } }, 400); }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const provinceName = typeof input.provinceName === "string" ? input.provinceName.trim() : "";
  const wardName = typeof input.wardName === "string" ? input.wardName.trim() : "";
  const streetAddress = typeof input.streetAddress === "string" ? input.streetAddress.trim() : "";
  if (name.length < 2 || !/^[0-9+() .-]{9,20}$/.test(phone) || !provinceName || !wardName || !streetAddress) return jsonWithCors(request, { error: { code: "INVALID_PROFILE", message: "Họ tên, số điện thoại và địa chỉ giao hàng hợp lệ là bắt buộc." } }, 422);
  try {
    const profile = await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: session.id }, data: { name, phone } });
      const customer = await tx.customer.update({ where: { userId: session.id }, data: { provinceCode: typeof input.provinceCode === "string" ? input.provinceCode : null, provinceName, wardCode: typeof input.wardCode === "string" ? input.wardCode : null, wardName, streetAddress } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "customer.profile.update", entity: "Customer", entityId: customer.id, details: { fields: ["name", "phone", "address"] } } });
      return customer;
    });
    return jsonWithCors(request, { user: { id: session.id, name, email: session.email, username: session.username, phone, role: "CUSTOMER", address: profile } });
  } catch { return jsonWithCors(request, { error: { code: "PROFILE_UPDATE_FAILED", message: "Chưa thể lưu hồ sơ." } }, 503); }
}
