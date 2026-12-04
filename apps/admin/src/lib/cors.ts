const DEFAULT_CUSTOMER_ORIGIN = "http://localhost:3000";

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function allowedCustomerOrigins(): string[] {
  const configured = process.env.CUSTOMER_ORIGIN;
  if (!configured) return [DEFAULT_CUSTOMER_ORIGIN];
  const parsed = configured
    .split(",")
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0);
  return parsed.length > 0 ? [...new Set(parsed)] : [DEFAULT_CUSTOMER_ORIGIN];
}

export function primaryCustomerOrigin(): string {
  return allowedCustomerOrigins()[0] ?? DEFAULT_CUSTOMER_ORIGIN;
}

export function corsHeaders(request: Request): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  });
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin) {
    const normalized = normalizeOrigin(requestOrigin);
    if (allowedCustomerOrigins().includes(normalized)) {
      headers.set("Access-Control-Allow-Origin", normalized);
      headers.set("Access-Control-Allow-Credentials", "true");
    }
  }
  return headers;
}

export function jsonWithCors(request: Request, body: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

export function jsonNoCors(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(extraHeaders ?? {}),
  });
  return new Response(JSON.stringify(body), { status, headers });
}
