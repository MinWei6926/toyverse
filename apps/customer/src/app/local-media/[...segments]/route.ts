import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

export const runtime = "nodejs";

const imageTypes: Record<string, string> = {
  ".jfif": "image/jpeg",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".png": "image/png",
};

export async function GET(_request: Request, { params }: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await params;
  if (!segments.length || segments.some((part) => part === "." || part === ".." || part.includes("/") || part.includes("\\"))) {
    return new Response("Not found", { status: 404 });
  }

  const [bucket, ...assetSegments] = segments;
  if ((bucket !== "toy_images" && bucket !== "brand" && bucket !== "Type_of_toys") || !assetSegments.length) {
    return new Response("Not found", { status: 404 });
  }

  const candidateRoots = [
    resolve(process.cwd(), "../../public", bucket),
    resolve(process.cwd(), "public", bucket),
  ];

  for (const assetRoot of candidateRoots) {
    const filePath = resolve(assetRoot, ...assetSegments);
    if (!filePath.startsWith(`${assetRoot}${sep}`)) continue;
    try {
      const image = await readFile(filePath);
      const contentType = imageTypes[extname(filePath).toLowerCase()];
      if (!contentType) return new Response("Unsupported media type", { status: 415 });
      return new Response(new Uint8Array(image), {
        headers: {
          "content-type": contentType,
          "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
          "x-content-type-options": "nosniff",
        },
      });
    } catch {
      continue;
    }
  }

  return new Response("Not found", { status: 404 });
}
