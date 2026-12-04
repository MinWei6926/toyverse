import { cookies } from "next/headers";
import { ADMIN_COOKIE, findSession } from "../../../../lib/auth";
import { jsonNoCors } from "../../../../lib/cors";
import { prisma } from "../../../../lib/prisma";
import { checkRateLimitAsync } from "../../../../lib/rate-limit";
import { buildToyverseWorkbookBuffer } from "../../../../lib/xlsx-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) {
    return jsonNoCors(
      { error: { code: "UNAUTHENTICATED", message: "Cần đăng nhập tài khoản Owner để xuất báo cáo Excel." } },
      401,
    );
  }
  if (session.role !== "OWNER") {
    return jsonNoCors(
      { error: { code: "FORBIDDEN", message: "Chỉ tài khoản Owner mới được phép xuất báo cáo toàn bộ dữ liệu." } },
      403,
    );
  }

  const limit = await checkRateLimitAsync("admin-export-xlsx", session.id, 10, 15 * 60_000);
  if (!limit.allowed) {
    return jsonNoCors(
      { error: { code: "RATE_LIMITED", message: "Bạn xuất file quá nhanh. Vui lòng thử lại sau ít phút." } },
      429,
      { "Retry-After": String(limit.retryAfterSeconds) },
    );
  }

  try {
    const { buffer, filename, summary } = await buildToyverseWorkbookBuffer();
    await prisma.auditLog
      .create({
        data: {
          actorId: session.id,
          action: "report.excel_exported",
          entity: "DatabaseExport",
          details: { filename, ...summary },
        },
      })
      .catch(() => undefined);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return jsonNoCors(
      { error: { code: "EXCEL_EXPORT_UNAVAILABLE", message: "Chưa thể xuất tệp Excel lúc này. Vui lòng thử lại." } },
      503,
    );
  }
}
