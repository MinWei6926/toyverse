import { createHash, randomBytes } from "node:crypto";

export function hashPasswordSetupToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createPasswordSetupToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashPasswordSetupToken(token), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) };
}

export function activationUrl(request: Request, token: string) {
  const origin = process.env.ADMIN_PUBLIC_URL || new URL(request.url).origin;
  return `${origin.replace(/\/$/, "")}/activate?token=${encodeURIComponent(token)}`;
}
