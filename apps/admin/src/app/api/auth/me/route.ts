import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";

export async function GET() {
  try {
    const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
    if (!session) return jsonNoCors({ error: { code: "UNAUTHENTICATED", message: "Vui lòng đăng nhập Admin." } }, 401);
    return jsonNoCors({ user: { id: session.id, name: session.name, email: session.email, role: session.role, assignedRoles: session.assignedRoles }, permissions: session.permissions });
  } catch { return jsonNoCors({ error: { code: "SESSION_UNAVAILABLE", message: "Không kiểm tra được phiên Admin." } }, 503); }
}
