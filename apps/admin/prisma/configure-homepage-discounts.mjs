import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";

dotenv.config({ path: process.env.ADMIN_ENV_FILE || ".env" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing; load the existing Admin environment without changing it.");
const databaseUrl = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname.replace(/^\[|\]$/g, "")) || databaseUrl.port !== "5433" || databaseUrl.pathname !== "/toyverse") {
  throw new Error("Refusing promotion configuration: only local toyverse PostgreSQL on port 5433 is allowed.");
}

const { PrismaClient } = await import("../src/generated/prisma/client.ts");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const configured = [
  { sku: "TV-0001", discountPercent: 10 },
  { sku: "TV-0002", discountPercent: 10 },
  { sku: "TV-0003", discountPercent: 10 },
  { sku: "TV-0005", discountPercent: 10 },
  { sku: "TV-0006", discountPercent: 8 },
  { sku: "TV-0007", discountPercent: 10 },
  { sku: "TV-0008", discountPercent: 10 },
  { sku: "TV-0009", discountPercent: 10 },
  { sku: "TV-0010", discountPercent: 8 },
  { sku: "TV-0011", discountPercent: 12 },
  { sku: "TV-0013", discountPercent: 8 },
];

try {
  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.product.findMany({ where: { sku: { in: configured.map(({ sku }) => sku) } } });
    if (rows.length !== configured.length) throw new Error("Expected products are missing; no promotion was changed.");
    const summaries = [];
    for (const entry of configured) {
      const product = rows.find((row) => row.sku === entry.sku);
      if (!product || product.status !== "IN_STOCK" || product.stock < 1) throw new Error(`${entry.sku} is not currently available; no promotion was changed.`);
      const alreadyConfigured = product.sale === entry.discountPercent && product.oldPrice !== null && product.price === Math.round(product.oldPrice * (100 - entry.discountPercent) / 100);
      const basePrice = product.oldPrice ?? product.price;
      if (product.sale !== null && !alreadyConfigured) throw new Error(`${entry.sku} already has a different promotion; refusing to overwrite it.`);
      if (alreadyConfigured) {
        summaries.push({ sku: product.sku, name: product.name, oldPriceVND: product.oldPrice, priceVND: product.price, salePercent: product.sale, mode: "ALREADY_CONFIGURED" });
        continue;
      }
      const promotionPrice = Math.round(basePrice * (100 - entry.discountPercent) / 100);
      if (!Number.isSafeInteger(promotionPrice) || promotionPrice < 1 || promotionPrice >= basePrice) throw new Error(`${entry.sku} produced an invalid promotion price.`);
      await tx.product.update({ where: { id: product.id }, data: { oldPrice: basePrice, price: promotionPrice, sale: entry.discountPercent } });
      await tx.auditLog.create({ data: {
        action: "product.homepage_promotion_configured", entity: "Product", entityId: product.id,
        details: { sku: product.sku, oldPriceVND: basePrice, priceVND: promotionPrice, salePercent: entry.discountPercent, configuration: "USER_REQUESTED_STORE_PROMOTION", costBasisUsed: false },
      } });
      summaries.push({ sku: product.sku, name: product.name, oldPriceVND: basePrice, priceVND: promotionPrice, salePercent: entry.discountPercent, mode: "CONFIGURED" });
    }
    return summaries;
  }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 30000 });
  console.log(JSON.stringify({ database: `${databaseUrl.hostname}:${databaseUrl.port}${databaseUrl.pathname}`, currency: "VND", promotions: result, note: "No source JSON, cost, inventory, or order data was changed. Product SAMPLE_UNVERIFIED and image UNVERIFIED labels remain." }, null, 2));
} finally {
  await prisma.$disconnect();
}
