import { cookies } from "next/headers";
import { ADMIN_COOKIE, clearSessionCookie, revokeSession } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";

export async function POST() {
  try { await revokeSession((await cookies()).get(ADMIN_COOKIE)?.value); } catch { /* browser cookie is always cleared */ }
  const response = jsonNoCors({ ok: true });
  response.headers.set("Set-Cookie", clearSessionCookie(ADMIN_COOKIE));
  return response;
}
