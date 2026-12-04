import { NextRequest } from "next/server";
import { corsHeaders, jsonWithCors } from "../../../../../lib/cors";
import { prisma } from "../../../../../lib/prisma";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

function mediaFor(product: {
  media: {
    key: string; alt: string; filename: string; externalURL: string | null; candidateImageURLs: unknown;
    searchReference: string | null; status: string; imageQuery: string; searchUrl: string; verificationStatus: string;
    verificationNote: string; localAssetDirectory: string; localAssetFiles: unknown; localAssetStatus: string;
  };
}) {
  const media = product.media;
  return {
    ...media,
    candidateImageURLs: Array.isArray(media.candidateImageURLs) ? media.candidateImageURLs : [],
    localAssetFiles: Array.isArray(media.localAssetFiles) ? media.localAssetFiles : [],
    localAssetStatus: media.localAssetStatus === "NO_LOCAL_FILES" ? "NO_LOCAL_FILES" : "LOCAL_PREVIEW_UNVERIFIED",
  };
}

function collectionProduct(product: {
  sku: string; name: string; slug: string; price: number; oldPrice: number | null; sale: number | null;
  stock: number; status: string; imageKey: string; description: string; specs: unknown;
  dataStatus: "SAMPLE_UNVERIFIED"; dataStatusNote: string; imageStatus: "UNVERIFIED"; imageStatusNote: string;
  brand: { name: string } | null; category: { name: string }; media: Parameters<typeof mediaFor>[0]["media"];
}) {
  return {
    sku: product.sku, name: product.name, slug: product.slug, brand: product.brand?.name ?? null,
    category: product.category.name, price: product.price, oldPrice: product.oldPrice, sale: product.sale,
    stock: product.stock, status: product.status, imageKey: product.imageKey, description: product.description,
    specs: product.specs, dataStatus: product.dataStatus, dataStatusNote: product.dataStatusNote,
    imageStatus: product.imageStatus, imageStatusNote: product.imageStatusNote, media: mediaFor({ media: product.media }),
  };
}

/** Discounts are explicitly configured in Product.price/oldPrice/sale; bestseller ranking uses non-cancelled orders synced with FIFO allocations & soldCount. */
export async function GET(request: NextRequest) {
  try {
    const [discounted, items] = await Promise.all([
      prisma.product.findMany({
        where: { status: "IN_STOCK", stock: { gt: 0 }, sale: { gt: 0 }, oldPrice: { not: null } },
        include: { brand: true, category: true, media: true },
        orderBy: [{ sale: "desc" }, { sku: "asc" }],
        take: 50,
      }),
      prisma.orderItem.findMany({
        where: {
          order: {
            status: { notIn: ["CANCELLED", "DELIVERY_FAILED"] },
            OR: [
              { customerNote: null },
              { NOT: { customerNote: { startsWith: "SAMPLE_FIXTURE" } } },
            ],
          },
          fifoAllocations: { some: {} },
        },
        select: { productId: true, quantity: true },
      }),
    ]);
    const discounts = discounted
      .filter((product) => product.oldPrice !== null && product.oldPrice > product.price)
      .map(collectionProduct);

    const unitsByProduct = new Map<string, number>();
    for (const item of items) unitsByProduct.set(item.productId, (unitsByProduct.get(item.productId) ?? 0) + item.quantity);
    const soldIds = [...unitsByProduct.keys()];
    const soldProducts = soldIds.length
      ? await prisma.product.findMany({ where: { id: { in: soldIds } }, include: { brand: true, category: true, media: true } })
      : [];
    const rankedOrdered = soldProducts
      .sort((a, b) =>
        (unitsByProduct.get(b.id) ?? 0) - (unitsByProduct.get(a.id) ?? 0) ||
        b.soldCount - a.soldCount ||
        a.sku.localeCompare(b.sku),
      )
      .slice(0, 10);

    const remainingNeeded = Math.max(0, 10 - rankedOrdered.length);
    const fallbackProducts = remainingNeeded > 0
      ? await prisma.product.findMany({
          where: {
            id: { notIn: rankedOrdered.map((p) => p.id) },
            status: "IN_STOCK",
            stock: { gt: 0 },
          },
          include: { brand: true, category: true, media: true },
          orderBy: [{ soldCount: "desc" }, { featured: "desc" }, { rating: "desc" }, { sku: "asc" }],
          take: remainingNeeded,
        })
      : [];

    const bestSellers = [...rankedOrdered, ...fallbackProducts]
      .slice(0, 10)
      .map((product, index) => ({ ...collectionProduct(product), rank: index + 1 }));

    return jsonWithCors(request, { discounts, bestSellers, source: "store-configured-promotions-and-fifo-orders" });
  } catch {
    return jsonWithCors(request, { error: { code: "COLLECTIONS_UNAVAILABLE", message: "Không thể tải bộ sưu tập lúc này." } }, 503);
  }
}
