import { clearSessionCookie, CUSTOMER_COOKIE, revokeSession } from "../../../../../lib/auth";
import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
export function OPTIONS(request: Request) { return new Response(null, { status: 204, headers: corsHeaders(request) }); }
export async function POST(request: Request) {
  const token = request.headers.get("cookie")?.split(";").map((v) => v.trim()).find((v) => v.startsWith(`${CUSTOMER_COOKIE}=`))?.slice(CUSTOMER_COOKIE.length + 1);
  try { await revokeSession(token); } catch { /* cookie removal still invalidates the browser session */ }
  const response = jsonWithCors(request, { ok: true });
  response.headers.set("Set-Cookie", clearSessionCookie(CUSTOMER_COOKIE));
  return response;
}
