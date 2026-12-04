import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import type { CatalogData } from "../../../packages/contracts/src/index";

const catalogPath = resolve(process.cwd(), "../../src/data/data.json");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const catalog = JSON.parse(await readFile(catalogPath, "utf8")) as CatalogData;

  await prisma.$transaction(async (tx) => {
    for (const categoryName of catalog.categories) {
      await tx.category.upsert({
        where: { name: categoryName },
        update: {},
        create: { name: categoryName },
      });
    }

    for (const brand of catalog.brands) {
      await tx.brand.upsert({
        where: { name: brand.name },
        update: {
          initial: brand.initial,
          accentColor: brand.accentColor,
          localLogoPath: brand.localLogoPath,
          logoStatus: brand.logoStatus,
        },
        create: {
          name: brand.name,
          initial: brand.initial,
          accentColor: brand.accentColor,
          localLogoPath: brand.localLogoPath,
          logoStatus: brand.logoStatus,
        },
      });
    }

    for (const media of catalog.media) {
      await tx.productMedia.upsert({
        where: { key: media.key },
        update: {
          alt: media.alt,
          filename: media.filename,
          externalURL: media.externalURL,
          candidateImageURLs: media.candidateImageURLs,
          searchReference: media.searchReference,
          status: media.status,
          imageQuery: media.imageQuery,
          searchUrl: media.searchUrl,
          verificationStatus: media.verificationStatus,
          verificationNote: media.verificationNote,
          localAssetDirectory: media.localAssetDirectory,
          localAssetFiles: media.localAssetFiles,
          localAssetStatus: media.localAssetStatus,
        },
        create: {
          key: media.key,
          alt: media.alt,
          filename: media.filename,
          externalURL: media.externalURL,
          candidateImageURLs: media.candidateImageURLs,
          searchReference: media.searchReference,
          status: media.status,
          imageQuery: media.imageQuery,
          searchUrl: media.searchUrl,
          verificationStatus: media.verificationStatus,
          verificationNote: media.verificationNote,
          localAssetDirectory: media.localAssetDirectory,
          localAssetFiles: media.localAssetFiles,
          localAssetStatus: media.localAssetStatus,
        },
      });
    }

    for (const product of catalog.products) {
      const category = await tx.category.findUniqueOrThrow({ where: { name: product.category } });
      const brand = product.brand
        ? await tx.brand.findUniqueOrThrow({ where: { name: product.brand } })
        : null;
      await tx.product.upsert({
        where: { sku: product.sku },
        update: {
          slug: product.slug,
          name: product.name,
          description: product.description,
          brandId: brand?.id ?? null,
          categoryId: category.id,
          price: product.price,
          oldPrice: product.oldPrice,
          sale: product.sale,
          stock: product.stock,
          status: product.status,
          featured: product.featured,
          soldCount: product.soldCount,
          rating: product.rating,
          specs: product.specs as Prisma.InputJsonValue,
          imageKey: product.imageKey,
          dataStatus: "SAMPLE_UNVERIFIED",
          dataStatusNote: product.dataStatusNote,
          imageStatus: "UNVERIFIED",
          imageStatusNote: product.imageStatusNote,
        },
        create: {
          sku: product.sku,
          slug: product.slug,
          name: product.name,
          description: product.description,
          brandId: brand?.id ?? null,
          categoryId: category.id,
          price: product.price,
          oldPrice: product.oldPrice,
          sale: product.sale,
          stock: product.stock,
          status: product.status,
          featured: product.featured,
          soldCount: product.soldCount,
          rating: product.rating,
          specs: product.specs as Prisma.InputJsonValue,
          imageKey: product.imageKey,
          dataStatus: "SAMPLE_UNVERIFIED",
          dataStatusNote: product.dataStatusNote,
          imageStatus: "UNVERIFIED",
          imageStatusNote: product.imageStatusNote,
        },
      });
    }
  });

  console.info(`Seeded ${catalog.products.length} sample products and ${catalog.media.length} unverified media records.`);
}

main()
  .catch((error: unknown) => {
    console.error("Catalog seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
