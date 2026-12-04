import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminShell } from "../../components/admin-shell";
import { SalesOverview } from "../../components/overview-dashboard";
import { ADMIN_COOKIE, findSession, hasPermission } from "../../lib/auth";
import { getSalesDashboardData } from "../../lib/dashboard-data";

export const dynamic = "force-dynamic";

export default async function SalesOverviewPage() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) redirect("/login");
  if (session.role === "OWNER") redirect("/");
  if (!session.assignedRoles.includes("sales") || !await hasPermission(session, "dashboard.read")) redirect("/login");
  const data = await getSalesDashboardData();
  return <AdminShell active="/sales"><SalesOverview data={data} /></AdminShell>;
}
