import dotenv from "dotenv";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";

dotenv.config({ path: process.env.ADMIN_ENV_FILE || ".env" });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing; load the existing Admin environment without changing it.");

const databaseUrl = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname.replace(/^\[|\]$/g, "")) || databaseUrl.pathname !== "/toyverse" || databaseUrl.port !== "5433") {
  throw new Error("Refusing catalog sync: this command is restricted to the local toyverse database on port 5433.");
}

const catalogPath = resolve(process.cwd(), "../../src/data/data.json");
const apply = process.argv.includes("--apply");
const { PrismaClient } = await import("../src/generated/prisma/client.ts");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

function validateCatalog(catalog) {
  if (!catalog || !Array.isArray(catalog.products) || !Array.isArray(catalog.categories) || !Array.isArray(catalog.brands) || !Array.isArray(catalog.media)) {
    throw new Error("Catalog must contain products, categories, brands, and media arrays.");
  }
  if (catalog.currency !== "VND" || catalog.dataQuality?.costBasis !== "NOT_PROVIDED") {
    throw new Error("Catalog currency/cost-basis markers do not match the expected VND, NOT_PROVIDED contract.");
  }

  const categories = new Set(catalog.categories);
  const brands = new Set(catalog.brands.map((brand) => brand.name));
  const media = new Set(catalog.media.map((entry) => entry.key));
  const skus = new Set();
  for (const product of catalog.products) {
    if (!product || typeof product.sku !== "string" || !product.sku.trim() || skus.has(product.sku)) throw new Error("Every product must have a unique non-empty SKU.");
    if (!Number.isSafeInteger(product.price) || product.price < 0) throw new Error(`Invalid base VND price for ${product.sku}.`);
    if (!categories.has(product.category) || !media.has(product.imageKey) || (product.brand && !brands.has(product.brand))) throw new Error(`Missing category, brand, or imageKey mapping for ${product.sku}.`);
    if (Object.keys(product).some((key) => /unitCost|costOfGoods|capital/i.test(key))) throw new Error(`Cost data is not accepted from catalog product ${product.sku}.`);
    skus.add(product.sku);
  }
  if (skus.size === 0) throw new Error("Refusing to synchronize an empty catalog.");
}

try {
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  validateCatalog(catalog);

  const [existingProducts, existingCategories, existingBrands, existingMedia] = await Promise.all([
    prisma.product.findMany({ select: { id: true, sku: true, price: true, oldPrice: true, sale: true, soldCount: true, status: true, stock: true } }),
    prisma.category.findMany({ select: { name: true } }),
    prisma.brand.findMany({ select: { name: true } }),
    prisma.productMedia.findMany({ select: { key: true } }),
  ]);
  const existingBySku = new Map(existingProducts.map((product) => [product.sku, product]));
  const completedSales = await prisma.$queryRaw`SELECT items."productId", SUM(items."quantity")::int AS "_sum_quantity" FROM "OrderItem" AS items JOIN "Order" AS orders ON orders."id" = items."orderId" WHERE orders."status" <> 'CANCELLED' AND (orders."customerNote" IS NULL OR orders."customerNote" NOT LIKE 'SAMPLE_FIXTURE%') AND EXISTS (SELECT 1 FROM "FifoAllocation" AS fa WHERE fa."orderItemId" = items."id") GROUP BY items."productId"`;
  const soldByProductId = new Map(completedSales.map((row) => [row.productId, row._sum_quantity ?? 0]));
  let priceChanges = 0;
  let clearedLegacyPromotionFields = 0;
  let configuredPromotionsPreserved = 0;
  let soldCountsToSynchronize = 0;
  let newProducts = 0;
  for (const product of catalog.products) {
    const current = existingBySku.get(product.sku);
    if (!current) { newProducts += 1; continue; }
    const preserveConfiguredPromotion = current.sale != null && current.sale > 0 && current.oldPrice === product.price && current.price < product.price;
    if (preserveConfiguredPromotion) configuredPromotionsPreserved += 1;
    else if (current.price !== product.price) priceChanges += 1;
    if ((current.oldPrice !== null || current.sale !== null) && !preserveConfiguredPromotion) clearedLegacyPromotionFields += 1;
    if (current.soldCount !== (soldByProductId.get(current.id) ?? 0)) soldCountsToSynchronize += 1;
  }

  console.log(JSON.stringify({
    mode: apply ? "APPLY" : "DRY_RUN",
    databaseTarget: `${databaseUrl.hostname}:${databaseUrl.port}${databaseUrl.pathname}`,
    catalogProducts: catalog.products.length,
    catalogMedia: catalog.media.length,
    categoryRowsToCreate: catalog.categories.filter((name) => !existingCategories.some((row) => row.name === name)).length,
    brandRowsToCreate: catalog.brands.filter((brand) => !existingBrands.some((row) => row.name === brand.name)).length,
    mediaRowsToCreate: catalog.media.filter((entry) => !existingMedia.some((row) => row.key === entry.key)).length,
    newProducts,
    basePriceChanges: priceChanges,
    configuredPromotionsPreserved,
    productsWithLegacyPromotionsToClear: clearedLegacyPromotionFields,
    soldCountsToSynchronize,
    inventoryAndOrdersWillBeWritten: false,
  }, null, 2));

  if (!apply) {
    console.log("Dry run only. Pass --apply to synchronize source-backed catalog fields; stock, lots, orders, payments, users, and credentials are never changed by this command.");
  } else {
    await prisma.$transaction(async (tx) => {
      for (const name of catalog.categories) {
        await tx.category.upsert({ where: { name }, create: { name }, update: {} });
      }
      for (const brand of catalog.brands) {
        await tx.brand.upsert({
          where: { name: brand.name },
          create: { name: brand.name, initial: brand.initial, accentColor: brand.accentColor, localLogoPath: brand.localLogoPath, logoStatus: brand.logoStatus },
          update: { initial: brand.initial, accentColor: brand.accentColor, localLogoPath: brand.localLogoPath, logoStatus: brand.logoStatus },
        });
      }
      for (const media of catalog.media) {
        const mediaData = {
          alt: media.alt, filename: media.filename, externalURL: media.externalURL,
          candidateImageURLs: media.candidateImageURLs, searchReference: media.searchReference,
          status: media.status, imageQuery: media.imageQuery, searchUrl: media.searchUrl,
          verificationStatus: "UNVERIFIED", verificationNote: media.verificationNote,
          localAssetDirectory: media.localAssetDirectory, localAssetFiles: media.localAssetFiles,
          localAssetStatus: media.localAssetStatus,
        };
        await tx.productMedia.upsert({ where: { key: media.key }, create: { key: media.key, ...mediaData }, update: mediaData });
      }
      for (const product of catalog.products) {
        const current = existingBySku.get(product.sku);
        const category = await tx.category.findUniqueOrThrow({ where: { name: product.category } });
        const brand = product.brand ? await tx.brand.findUniqueOrThrow({ where: { name: product.brand } }) : null;
        const preserveConfiguredPromotion = current?.sale != null && current.sale > 0 && current.oldPrice === product.price && current.price < product.price;
        const productData = {
          slug: product.slug, name: product.name, description: product.description,
          brandId: brand?.id ?? null, categoryId: category.id, price: preserveConfiguredPromotion ? current.price : product.price,
          oldPrice: preserveConfiguredPromotion ? product.price : null, sale: preserveConfiguredPromotion ? current.sale : null,
          soldCount: soldByProductId.get(current?.id) ?? 0, specs: product.specs,
          imageKey: product.imageKey, dataStatus: "SAMPLE_UNVERIFIED",
          dataStatusNote: product.dataStatusNote, imageStatus: "UNVERIFIED",
          imageStatusNote: product.imageStatusNote,
        };
        const removePreOrderStatus = current && ["PREORDER", "PRE_ORDER"].includes(current.status);
        await tx.product.upsert({
          where: { sku: product.sku },
          create: {
            sku: product.sku, ...productData, stock: 0, status: "OUT_OF_STOCK",
            featured: false, rating: null,
          },
          update: { ...productData, ...(removePreOrderStatus ? { status: current.stock > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } : {}) },
        });
      }
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 30000 });
    console.log("Catalog synchronization completed. Unverified data/media labels were retained; no inventory lot or cost was inferred from selling price.");
  }
} finally {
  await prisma.$disconnect();
}
