import crypto from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";

dotenv.config({ path: process.env.ADMIN_ENV_FILE || ".env" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing; load the existing apps/admin/.env without changing it.");
const databaseUrl = new URL(process.env.DATABASE_URL);
if (!/[.]?(localhost|127[.]0[.]0[.]1|::1)$/.test(databaseUrl.hostname) || databaseUrl.pathname !== "/toyverse" || databaseUrl.port !== "5433") {
  throw new Error("Refusing fixture access: this script is restricted to the local toyverse database on port 5433.");
}

const apiBase = (process.env.TOYVERSE_API_URL || "http://localhost:3001").replace(/\/$/, "");
const evidenceFile = process.env.TOYVERSE_SAMPLE_LOT_EVIDENCE_FILE || "./prisma/customer-fixture-evidence.json";
const apply = process.argv.includes("--apply");
const enabled = process.env.TOYVERSE_ENABLE_SAMPLE_FIXTURES === "true";
const created = [];
const { PrismaClient } = await import("../src/generated/prisma/client.ts");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const safeExit = async (message, code = 0) => {
  console.log(message);
  await prisma["$" + "disconnect"]();
  process.exit(code);
};

try {
  const health = await fetch(`${apiBase}/api/health`, { signal: AbortSignal.timeout(3000) });
  if (!health.ok) throw new Error(`API health returned HTTP ${health.status} at ${apiBase}`);
  const availableLotCount = await prisma.stockLot.count({ where: { quantityRemaining: { gt: 0 }, costConfirmedAt: { not: null }, sourceDocumentReference: { not: null } } });
  if (!availableLotCount) await safeExit("Blocked safely: no available FIFO lots have both a recorded source document and confirmed cost in the local database. No customer, order, payment, stock, or credential was written. Record and confirm real lots through Admin before running this fixture.", 2);

  const evidence = JSON.parse(await (await import("node:fs/promises")).readFile(evidenceFile, "utf8"));
  if (!Array.isArray(evidence.lots) || evidence.lots.length < 2) {
    throw new Error(`Evidence manifest must list at least two verified lots: ${evidenceFile}`);
  }

  const verifiedLots = [];
  const seenSkus = new Set();
  for (const entry of evidence.lots.slice(0, 2)) {
    if (!entry || typeof entry.sku !== "string" || typeof entry.lotCode !== "string" || typeof entry.documentReference !== "string" || entry.documentReference.trim().length < 4) {
      throw new Error("Each manifest row needs sku, lotCode, and a documentReference checked against the actual receipt/opening document.");
    }
    if ("unitCost" in entry || "price" in entry) throw new Error("Do not provide a cost or price in the fixture manifest; unitCost must come from the recorded FIFO lot.");
    if (seenSkus.has(entry.sku)) throw new Error("Use two different SKUs so each sample order has its own preflighted stock line.");
    seenSkus.add(entry.sku);
    const product = await prisma.product.findUnique({ where: { sku: entry.sku }, include: { stockLots: { where: { quantityRemaining: { gt: 0 }, costConfirmedAt: { not: null }, sourceDocumentReference: { not: null } }, orderBy: [{ receivedAt: "asc" }, { id: "asc" }] } } });
    const activeLots = product?.stockLots ?? [];
    const lot = activeLots.length === 1 && activeLots[0].lotCode === entry.lotCode ? activeLots[0] : undefined;
    if (!product || product.status !== "IN_STOCK" || product.stock < 1 || !lot || !Number.isSafeInteger(lot.unitCost) || lot.unitCost < 0) {
      throw new Error(`No available stock and recorded FIFO cost for ${entry.sku}/${entry.lotCode}; no accounts or orders were created.`);
    }
    if (lot.sourceDocumentReference !== entry.documentReference.trim() || !lot.costConfirmedAt || !lot.costConfirmedById) throw new Error(`Lot lacks an exact recorded source document or cost-confirmation actor for ${entry.sku}/${entry.lotCode}; no accounts or orders were created.`);
    const sourceMovement = await prisma.inventoryMovement.findFirst({ where: { productId: product.id, stockLotId: lot.id, type: { in: ["OPENING", "RECEIPT"] }, reference: entry.documentReference.trim() } });
    if (!sourceMovement) throw new Error(`Document reference does not exactly match an OPENING/RECEIPT movement for ${entry.sku}/${entry.lotCode}; no accounts or orders were created.`);
    verifiedLots.push({ sku: product.sku, lotCode: lot.lotCode });
  }

  if (!apply) {
    await safeExit(`Dry run only. Two sample COD orders can be attempted through ${apiBase}; existing FIFO document evidence and costs were read from DB. No account, order, stock, or credential was written.\nUse --apply together with TOYVERSE_ENABLE_SAMPLE_FIXTURES=true only after reviewing both source documents and confirming that consuming one unit from each listed lot is acceptable.`, 0);
  }
  if (!enabled) throw new Error("Refusing writes. Set TOYVERSE_ENABLE_SAMPLE_FIXTURES=true for this one local run and pass --apply.");
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to create sample fixtures in production.");

  const runId = crypto.randomBytes(3).toString("hex");
  for (const [index, lot] of verifiedLots.entries()) {
    const password = crypto.randomBytes(18).toString("base64url");
    const email = `toyverse.sample.${runId}.${index + 1}@example.test`;
    const cookieName = "toyverse_customer_session";
    const registration = await fetch(`${apiBase}/api/store/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ name: `Khách thử nghiệm ${index + 1}`, email, password, phone: `090000000${index + 1}`, provinceName: "Địa chỉ thử nghiệm", wardName: "Phường mẫu", streetAddress: "Không dùng giao nhận thật" }),
    });
    const registrationBody = await registration.json();
    if (!registration.ok) throw new Error(`Registration failed for ${email}: ${registrationBody?.error?.message || registration.status}`);
    const fixture = { email, tempPassword: password, activationUrl: null, orderCode: null, paymentStatus: "NOT_CREATED", sku: lot.sku };
    created.push(fixture);
    const cookies = registration.headers.getSetCookie?.() ?? [registration.headers.get("set-cookie") ?? ""];
    const cookie = cookies.map((value) => value.split(";")[0]).find((value) => value.startsWith(`${cookieName}=`));
    if (!cookie) throw new Error(`Registration did not return ${cookieName} for ${email}. Account may exist without a purchase; inspect it before retrying.`);

    const orderResponse = await fetch(`${apiBase}/api/store/orders`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Cookie: cookie, "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({
        items: [{ sku: lot.sku, quantity: 1 }], paymentMethod: "COD",
        shippingAddress: { recipientName: `Khách thử nghiệm ${index + 1}`, phone: `090000000${index + 1}`, email, provinceName: "Địa chỉ thử nghiệm", wardName: "Phường mẫu", streetAddress: "Không dùng giao nhận thật" },
        note: "SAMPLE_FIXTURE: Tài khoản và đơn đặt thử nghiệm; không đóng gói, không giao hàng, không xác nhận đã thu tiền.",
      }),
    });
    const orderBody = await orderResponse.json();
    if (!orderResponse.ok) throw new Error(`Order was blocked for ${email}: ${orderBody?.error?.message || orderResponse.status}. The account exists; no cost or inventory was guessed.`);
    fixture.orderCode = orderBody.order?.orderCode ?? null;
    fixture.paymentStatus = orderBody.order?.paymentStatus ?? "UNKNOWN";
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const activationToken = crypto.randomBytes(32).toString("base64url");
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash: null, passwordSetupRequired: true, passwordSetupTokenHash: crypto.createHash("sha256").update(activationToken).digest("hex"), passwordSetupExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } }),
      prisma.userSession.deleteMany({ where: { userId: user.id } }),
      prisma.auditLog.create({ data: { action: "account.sample_fixture_password_setup_issued", entity: "User", entityId: user.id, details: { email, expiresInHours: 24, marker: "SAMPLE_FIXTURE" } } }),
    ]);
    fixture.activationUrl = `${(process.env.ADMIN_PUBLIC_URL || "http://localhost:3001").replace(/\/$/, "")}/activate?token=${activationToken}`;
  }

  console.log("Created local SAMPLE_FIXTURE customers/orders. COD remains unpaid and inventory was allocated from verified FIFO lots:");
  console.log(JSON.stringify(created.map(({ tempPassword, ...fixture }) => fixture), null, 2));
  console.log("Accounts have no password; each one-time activation URL expires in 24 hours. The random checkout password was cleared after order creation.");
} catch (error) {
  if (created.length) {
    for (const fixture of created) {
      try {
        const user = await prisma.user.findUnique({ where: { email: fixture.email }, select: { id: true } });
        if (!user) continue;
        const activationToken = crypto.randomBytes(32).toString("base64url");
        await prisma.$transaction([
          prisma.user.update({ where: { id: user.id }, data: { passwordHash: null, passwordSetupRequired: true, passwordSetupTokenHash: crypto.createHash("sha256").update(activationToken).digest("hex"), passwordSetupExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } }),
          prisma.userSession.deleteMany({ where: { userId: user.id } }),
        ]);
        fixture.activationUrl = `${(process.env.ADMIN_PUBLIC_URL || "http://localhost:3001").replace(/\/$/, "")}/activate?token=${activationToken}`;
      } catch { /* Leave the error visible; never print or preserve a temporary password. */ }
    }
    console.error("Partial fixture run. Inspect the listed orders and issue links before retrying:", JSON.stringify(created.map(({ tempPassword, ...fixture }) => fixture), null, 2));
  }
  throw error;
} finally {
  await prisma["$" + "disconnect"]();
}
