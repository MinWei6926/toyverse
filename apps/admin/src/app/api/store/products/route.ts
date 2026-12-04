import { NextRequest } from "next/server";
import type { Brand, Product, ProductMedia } from "@toyverse/contracts";
import { corsHeaders, jsonWithCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";

const MAX_PAGE_SIZE = 100;

function boundedInteger(value: string | null, fallback: number, min: number, max: number) {
  if (value === null || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function normalizeBrand(record: { name: string; initial: string; accentColor: string; localLogoPath: string | null; logoStatus: string }): Brand {
  return {
    name: record.name,
    initial: record.initial,
    accentColor: record.accentColor,
    localLogoPath: record.localLogoPath,
    logoStatus: record.logoStatus === "LOCAL_FILE_UNVERIFIED" ? "LOCAL_FILE_UNVERIFIED" : "NO_MATCHING_LOCAL_LOGO",
  };
}

export async function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const page = boundedInteger(params.get("page"), 1, 1, 1_000_000);
  const pageSize = boundedInteger(params.get("pageSize"), 100, 1, MAX_PAGE_SIZE);
  const q = params.get("q")?.trim().slice(0, 120) ?? "";
  const slug = params.get("slug")?.trim().slice(0, 160);
  const skusParam = params.get("skus")?.trim();
  const skus = skusParam ? skusParam.split(",").map((s) => s.trim()).filter((s) => /^[A-Za-z0-9_-]{1,64}$/.test(s)).slice(0, 50) : [];
  const category = params.get("category")?.trim().slice(0, 100);
  const brand = params.get("brand")?.trim().slice(0, 100);
  const status = params.get("status")?.trim().slice(0, 40);
  const discountedParam = params.get("discounted")?.trim().toLowerCase();
  const discountedOnly = discountedParam === "true" || discountedParam === "1";
  const sort = params.get("sort");

  try {
    const where = {
      ...(slug ? { slug } : {}),
      ...(skus.length ? { sku: { in: skus } } : {}),
      ...(q ? { OR: [
        { name: { contains: q, mode: "insensitive" as const } },
        { sku: { contains: q, mode: "insensitive" as const } },
        { brand: { name: { contains: q, mode: "insensitive" as const } } },
      ] } : {}),
      ...(category ? { category: { name: category } } : {}),
      ...(brand ? { brand: { name: brand } } : {}),
      ...(status ? { status } : {}),
      ...(discountedOnly ? { sale: { gt: 0 }, oldPrice: { not: null } } : {}),
    };
    const orderBy = sort === "price_asc" ? { price: "asc" as const }
      : sort === "price_desc" ? { price: "desc" as const }
      : sort === "name" ? { name: "asc" as const }
      : sort === "newest" ? { createdAt: "desc" as const }
      : { name: "asc" as const };

    const [rows, total, categoryRows, brandRows] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        include: { category: true, brand: true, media: true },
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
      prisma.category.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
      prisma.brand.findMany({ orderBy: { name: "asc" } }),
    ]);

    const products: Product[] = rows.map((row) => ({
      name: row.name,
      slug: row.slug,
      sku: row.sku,
      brand: row.brand?.name ?? null,
      category: row.category.name,
      price: row.price,
      oldPrice: row.oldPrice,
      sale: row.sale,
      stock: row.stock,
      status: row.status,
      featured: row.featured,
      soldCount: row.soldCount,
      rating: row.rating,
      imageKey: row.imageKey,
      description: row.description,
      specs: row.specs as Record<string, unknown>,
      dataStatus: row.dataStatus,
      dataStatusNote: row.dataStatusNote,
      imageStatus: row.imageStatus,
      imageStatusNote: row.imageStatusNote,
    }));
    const media: ProductMedia[] = rows.map((row) => ({
      key: row.media.key,
      alt: row.media.alt,
      filename: row.media.filename,
      externalURL: row.media.externalURL,
      candidateImageURLs: Array.isArray(row.media.candidateImageURLs) ? row.media.candidateImageURLs as string[] : [],
      searchReference: row.media.searchReference,
      status: row.media.status,
      imageQuery: row.media.imageQuery,
      searchUrl: row.media.searchUrl,
      verificationStatus: row.media.verificationStatus,
      verificationNote: row.media.verificationNote,
      localAssetDirectory: row.media.localAssetDirectory,
      localAssetFiles: Array.isArray(row.media.localAssetFiles) ? row.media.localAssetFiles as string[] : [],
      localAssetStatus: row.media.localAssetStatus === "NO_LOCAL_FILES" ? "NO_LOCAL_FILES" : "LOCAL_PREVIEW_UNVERIFIED",
    }));

    return jsonWithCors(request, {
      products,
      media,
      categories: categoryRows.map((row) => row.name),
      brands: brandRows.map(normalizeBrand),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      source: "postgresql",
    });
  } catch {
    return jsonWithCors(request, { error: { code: "CATALOG_UNAVAILABLE", message: "Không thể tải catalog lúc này." } }, 503);
  }
}
