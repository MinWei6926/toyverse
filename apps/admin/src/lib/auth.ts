import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { UserRole } from "../generated/prisma/client";
import { allowedCustomerOrigins } from "./cors";
import { prisma } from "./prisma";

export const CUSTOMER_COOKIE = "toyverse_customer_session";
export const ADMIN_COOKIE = "toyverse_admin_session";
const CUSTOMER_TTL = 30 * 24 * 60 * 60;
const ADMIN_TTL = 8 * 60 * 60;
const SALES_ALLOWED_PERMISSIONS = new Set([
  "dashboard.read", "orders.read", "orders.status.shipping", "orders.status.delivered",
  "orders.cancel.review", "customers.read", "support.read", "support.respond",
  "products.read",
]);

function isSecureCookieEnv(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL === "1" ||
    (process.env.ADMIN_PUBLIC_URL ?? "").trim().startsWith("https://")
  );
}

function getAdminOrigin(): string | null {
  const configured = process.env.ADMIN_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return vercelHost ? `https://${vercelHost.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}` : null;
}

function shouldUseCrossSiteCustomerCookie(): boolean {
  if (!isSecureCookieEnv()) return false;
  const override = process.env.TOYVERSE_CROSS_SITE_COOKIE?.trim().toLowerCase();
  if (override === "true") return true;
  if (override === "false") return false;
  const adminOrigin = getAdminOrigin();
  return allowedCustomerOrigins().some((origin) => origin.startsWith("https://") && origin !== adminOrigin);
}

function cookieSecurityAttributes(cookieName: string): string {
  const secure = isSecureCookieEnv();
  const sameSite = cookieName === CUSTOMER_COOKIE && shouldUseCrossSiteCustomerCookie() ? "None" : "Lax";
  return `Path=/; HttpOnly; SameSite=${sameSite}${secure || sameSite === "None" ? "; Secure" : ""}`;
}

export function hashPassword(password: string) { return bcrypt.hash(password, 12); }

export function verifyPassword(password: string, encoded: string) { return bcrypt.compare(password, encoded); }

export function sessionCookie(token: string, role: UserRole) {
  const isCustomer = role === "CUSTOMER";
  const cookieName = isCustomer ? CUSTOMER_COOKIE : ADMIN_COOKIE;
  const ttl = isCustomer ? CUSTOMER_TTL : ADMIN_TTL;
  return `${cookieName}=${token}; ${cookieSecurityAttributes(cookieName)}; Max-Age=${ttl}`;
}

export function clearSessionCookie(name: string) {
  return `${name}=; ${cookieSecurityAttributes(name)}; Max-Age=0`;
}

export async function createSession(userId: string, role: UserRole) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (role === "CUSTOMER" ? CUSTOMER_TTL : ADMIN_TTL) * 1000);
  await prisma.userSession.create({ data: { tokenHash: createHash("sha256").update(token).digest("hex"), userId, expiresAt } });
  return token;
}

export async function findSession(token: string | undefined, expected: "CUSTOMER" | "ADMIN") {
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          userRoles: {
            include: {
              role: {
                include: { permissions: { include: { permission: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.active) return null;
  if (expected === "CUSTOMER" ? session.user.role !== "CUSTOMER" : !["OWNER", "ADMIN", "STAFF"].includes(session.user.role)) return null;
  const assignedRoles = session.user.userRoles.map((assignment) => assignment.role.key);
  const isSales = session.user.role !== "OWNER" && assignedRoles.includes("sales");
  const assignedPermissions = session.user.role === "OWNER"
    ? ["*"]
    : session.user.userRoles.flatMap((assignment) => assignment.role.permissions.map((entry) => entry.permission.key));
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    username: session.user.username,
    phone: session.user.phone,
    role: session.user.role,
    customer: session.user.role === "CUSTOMER" ? await prisma.customer.findUnique({ where: { userId: session.user.id } }) : null,
    permissions: isSales ? [...new Set([...assignedPermissions.filter((permission) => SALES_ALLOWED_PERMISSIONS.has(permission)), "products.read"])] : assignedPermissions,
    assignedRoles,
    sessionId: session.id,
  };
}

export async function revokeSession(token: string | undefined) {
  if (!token) return;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.userSession.deleteMany({ where: { tokenHash } });
}

export async function hasPermission(session: Awaited<ReturnType<typeof findSession>>, permission: string) {
  return !!session && (session.role === "OWNER" || session.permissions.includes("*") || session.permissions.includes(permission));
}
