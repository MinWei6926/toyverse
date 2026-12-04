import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";

const { Client } = pg;

if (process.env.VERCEL !== "1" && process.env.TOYVERSE_RUN_CLOUD_PREPARE !== "1") {
  console.log("Skipping vercel-prepare outside Vercel build environment.");
  process.exit(0);
}

const migrationUrl = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
if (!migrationUrl) {
  throw new Error("DATABASE_URL or DATABASE_URL_UNPOOLED is required during Vercel build.");
}

const prismaEnv = {
  ...process.env,
  DATABASE_URL: migrationUrl,
};

console.log("Running Prisma migrate deploy against Cloud PostgreSQL...");
execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["prisma", "migrate", "deploy"],
  {
    cwd: process.cwd(),
    env: prismaEnv,
    stdio: "inherit",
  },
);

const client = new Client({ connectionString: migrationUrl });
await client.connect();

try {
  const { rows } = await client.query(`SELECT COUNT(*)::int AS cnt FROM "Product"`);
  const existingCount = rows[0]?.cnt ?? 0;
  if (existingCount > 0) {
    console.log(`Cloud catalog already initialized (${existingCount} products); skipping catalog bootstrap.`);
    process.exit(0);
  }

  const catalogPath = resolve(process.cwd(), "../../src/data/data.json");
  if (!existsSync(catalogPath)) {
    console.log("Local catalog source src/data/data.json not present in repository; skipping optional catalog bootstrap.");
    process.exit(0);
  }
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  if (!catalog || !Array.isArray(catalog.products) || catalog.currency !== "VND") {
    throw new Error("Invalid catalog source contract.");
  }

  const now = new Date();
  await client.query("BEGIN");
  try {
    const categoryIds = new Map();
    for (const name of catalog.categories) {
      const id = randomUUID();
      const res = await client.query(
        `INSERT INTO "Category" ("id", "name", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $3)
         ON CONFLICT ("name") DO UPDATE SET "updatedAt" = EXCLUDED."updatedAt"
         RETURNING "id"`,
        [id, name, now],
      );
      categoryIds.set(name, res.rows[0].id);
    }

    const brandIds = new Map();
    for (const brand of catalog.brands) {
      const id = randomUUID();
      const res = await client.query(
        `INSERT INTO "Brand" ("id", "name", "initial", "accentColor", "localLogoPath", "logoStatus", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
         ON CONFLICT ("name") DO UPDATE SET "updatedAt" = EXCLUDED."updatedAt"
         RETURNING "id"`,
        [id, brand.name, brand.initial, brand.accentColor, brand.localLogoPath ?? null, brand.logoStatus, now],
      );
      brandIds.set(brand.name, res.rows[0].id);
    }

    for (const media of catalog.media) {
      await client.query(
        `INSERT INTO "ProductMedia" (
           "key", "alt", "filename", "externalURL", "candidateImageURLs", "searchReference",
           "status", "imageQuery", "searchUrl", "verificationStatus", "verificationNote",
           "localAssetDirectory", "localAssetFiles", "localAssetStatus", "createdAt", "updatedAt"
         )
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, 'UNVERIFIED'::"MediaVerificationStatus", $10, $11, $12::jsonb, $13, $14, $14)
         ON CONFLICT ("key") DO NOTHING`,
        [
          media.key,
          media.alt,
          media.filename,
          media.externalURL ?? null,
          JSON.stringify(media.candidateImageURLs ?? []),
          media.searchReference ?? null,
          media.status,
          media.imageQuery,
          media.searchUrl,
          media.verificationNote,
          media.localAssetDirectory,
          JSON.stringify(media.localAssetFiles ?? []),
          media.localAssetStatus,
          now,
        ],
      );
    }

    for (const product of catalog.products) {
      const categoryId = categoryIds.get(product.category);
      const brandId = product.brand ? (brandIds.get(product.brand) ?? null) : null;
      await client.query(
        `INSERT INTO "Product" (
           "id", "sku", "slug", "name", "description", "brandId", "categoryId",
           "price", "oldPrice", "sale", "stock", "status", "featured", "soldCount", "rating",
           "specs", "imageKey", "dataStatus", "dataStatusNote", "imageStatus", "imageStatusNote",
           "createdAt", "updatedAt"
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, NULL, NULL, 0, 'OUT_OF_STOCK', false, 0, NULL,
           $9::jsonb, $10, 'SAMPLE_UNVERIFIED'::"ProductDataStatus", $11,
           'UNVERIFIED'::"MediaVerificationStatus", $12, $13, $13
         )
         ON CONFLICT ("sku") DO NOTHING`,
        [
          randomUUID(),
          product.sku,
          product.slug,
          product.name,
          product.description,
          brandId,
          categoryId,
          product.price,
          JSON.stringify(product.specs ?? {}),
          product.imageKey,
          product.dataStatusNote,
          product.imageStatusNote,
          now,
        ],
      );
    }

    await client.query("COMMIT");
    console.log(
      `Bootstrapped clean Cloud catalog: ${catalog.categories.length} categories, ${catalog.brands.length} brands, ${catalog.products.length} products (stock=0, OUT_OF_STOCK, no inferred cost).`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
} finally {
  await client.end();
}
