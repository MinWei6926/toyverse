"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { useAdminSession } from "./admin-session-provider";

type AdminLink = { href: string; label: string; permission: string };

const ownerLinks: AdminLink[] = [
  { href: "/", label: "Tổng quan", permission: "dashboard.read" },
  { href: "/products", label: "Quản lý sản phẩm", permission: "products.read" },
  { href: "/prices", label: "Quản lý giá bán", permission: "prices.read" },
  { href: "/orders", label: "Quản lý đơn hàng", permission: "orders.read" },
  { href: "/returns", label: "Đổi trả & Hoàn tiền", permission: "orders.return.review" },
  { href: "/customers", label: "Khách hàng", permission: "customers.read" },
  { href: "/inventory", label: "Kho hàng & FIFO", permission: "inventory.read" },
  { href: "/suppliers", label: "Nhà cung cấp & Nhập hàng", permission: "purchasing.read" },
  { href: "/payments", label: "Thanh toán & Đối soát", permission: "payments.read" },
  { href: "/finance", label: "Tài chính & Chi phí", permission: "finance.read" },
  { href: "/support", label: "Hỗ trợ khách hàng", permission: "support.read" },
  { href: "/roles", label: "Nhân viên & Phân quyền", permission: "roles.read" },
  { href: "/settings", label: "Cài đặt", permission: "settings.read" },
  { href: "/audit", label: "Nhật ký hoạt động", permission: "audit.read" },
];
const salesLinks: AdminLink[] = [
  { href: "/sales", label: "Tổng quan bán hàng", permission: "dashboard.read" },
  { href: "/product-lookup", label: "Tra cứu sản phẩm", permission: "products.read" },
  { href: "/orders", label: "Đơn hàng", permission: "orders.read" },
  { href: "/customers", label: "Khách hàng", permission: "customers.read" },
  { href: "/support", label: "Hỗ trợ khách hàng", permission: "support.read" },
];

export function AdminShell({ active, children }: { active: string; children: ReactNode }) {
  const pathname = usePathname();
  const { user, permissions, checked, collapsed, setCollapsed, clearSession } = useAdminSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);
  async function logout() {
    try { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }); } finally { clearSession(); window.location.assign("/login"); }
  }
  if (!checked) return <main className="admin-access-state" role="status">Đang xác thực phiên Admin…</main>;
  if (!user) return <main className="admin-access-state"><section><small>TOYVERSE ADMIN</small><h1>Cần đăng nhập để tiếp tục</h1><p>Màn hình vận hành và dữ liệu khách hàng chỉ dành cho tài khoản được cấp quyền.</p><Link href="/login" className="admin-primary-button">Đăng nhập Admin</Link></section></main>;
  const isSales = user.role !== "OWNER" && user.assignedRoles?.includes("sales");
  const isOwner = user.role === "OWNER";
  const links = isOwner
    ? ownerLinks
    : isSales
      ? salesLinks
      : ownerLinks.filter((link) => link.href !== "/" && (permissions.includes("*") || permissions.includes(link.permission)));
  const requiredPermission = [...ownerLinks, ...salesLinks].find((link) => link.href === active)?.permission;
  const canView = (isOwner || links.some((link) => link.href === active)) &&
    (!requiredPermission || isOwner || permissions.includes("*") || permissions.includes(requiredPermission));
  const roleLabel = isOwner ? "Owner" : isSales ? "Sales" : (user.assignedRoles?.[0] ?? user.role);
  const homeHref = isOwner ? "/" : isSales ? "/sales" : (links[0]?.href ?? "/login");
  return <main className={`admin-shell ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-mobile-open" : ""}`}>
    {mobileOpen && <button className="admin-sidebar-scrim" aria-label="Đóng menu" onClick={() => setMobileOpen(false)} />}
    <aside className="admin-sidebar" aria-label={`Menu ${roleLabel}`}>
      <Link className="admin-logo" href={homeHref} aria-label="Toyverse Admin, về tổng quan">T <span>toyverse<small>ADMIN CONSOLE</small></span></Link>
      <div className="sidebar-role"><span className="nav-label">MENU {isOwner ? "OWNER" : isSales ? "SALES" : "NHÂN SỰ"}</span><button className="sidebar-collapse" type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"} aria-expanded={!collapsed}>{collapsed ? "›" : "‹"}</button></div>
      <nav className="admin-nav">{links.map(({ href, label }) => <Link className={`nav-item ${active === href ? "is-active" : ""}`} href={href} key={href} title={collapsed ? label : undefined} aria-current={active === href ? "page" : undefined}><span className="nav-marker" aria-hidden="true"/><span className="nav-item-label">{label}</span></Link>)}</nav>
      <small className="sidebar-foot">Quyền truy cập được kiểm tra trên từng API.</small>
    </aside>
    <section className="admin-main"><header className="admin-topbar"><div className="admin-topbar-title"><button type="button" className="mobile-menu-toggle" onClick={() => setMobileOpen(true)} aria-label="Mở menu" aria-expanded={mobileOpen}>☰</button><span>TOYVERSE <b>/</b> {links.find(({ href }) => href === active)?.label ?? "VẬN HÀNH"}</span></div><div className="admin-user-menu"><span>{user.name} · {roleLabel}</span><button type="button" onClick={logout}>Đăng xuất</button></div></header><div className="admin-content">{canView ? children : <section className="admin-empty-state" role="alert"><h1>Chưa được cấp quyền</h1><p>Tài khoản {roleLabel} không được phép mở màn hình này.</p></section>}</div></section>
  </main>;
}
