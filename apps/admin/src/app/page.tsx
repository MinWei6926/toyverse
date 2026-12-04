import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminShell } from "../components/admin-shell";
import { OwnerOverview } from "../components/overview-dashboard";
import { ADMIN_COOKIE, findSession, hasPermission } from "../lib/auth";
import { getOwnerDashboardData } from "../lib/dashboard-data";

export const dynamic = "force-dynamic";

const STAFF_LANDING_ROUTES: Array<[string, string]> = [
  ["orders.read", "/orders"],
  ["inventory.read", "/inventory"],
  ["products.read", "/products"],
  ["customers.read", "/customers"],
  ["support.read", "/support"],
  ["orders.return.review", "/returns"],
  ["payments.read", "/payments"],
];

export default async function AdminHomePage() {
  const session = await findSession((await cookies()).get(ADMIN_COOKIE)?.value, "ADMIN");
  if (!session) redirect("/login");
  if (session.role !== "OWNER") {
    if (session.assignedRoles.includes("sales")) redirect("/sales");
    const firstAllowed = STAFF_LANDING_ROUTES.find(([perm]) => session.permissions.includes("*") || session.permissions.includes(perm));
    redirect(firstAllowed ? firstAllowed[1] : "/login");
  }
  if (!await hasPermission(session, "dashboard.read")) redirect("/login");
  const data = await getOwnerDashboardData();
  return <AdminShell active="/"><OwnerOverview data={data} /></AdminShell>;
}
