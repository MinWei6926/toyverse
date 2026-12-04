"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { clearCustomerSessionCache, fetchCustomerSession, getStoreApiBase } from "../lib/store-api";
import { CartLink, restoreCartAfterLogout } from "./cart-store";
import { HeaderSearch } from "./header-search";
import { OrderLookupDialog } from "./order-lookup-dialog";

const HEADER_USER_CACHE_KEY = "toyverse-header-user";

export function StoreHeader() {
  const pathname = usePathname();
  const homeActive = pathname === "/";
  const productActive = pathname.startsWith("/products");
  const supportActive = pathname.startsWith("/support");
  const [customer, setCustomer] = useState<{ name: string } | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(HEADER_USER_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { name?: string };
        if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
          setCustomer({ name: parsed.name });
        }
      }
    } catch {}

    const onProfileUpdated = (event: Event) => {
      const name = (event as CustomEvent<{ name?: string }>).detail?.name;
      if (typeof name === "string" && name.trim()) {
        setCustomer({ name });
        try { sessionStorage.setItem(HEADER_USER_CACHE_KEY, JSON.stringify({ name })); } catch {}
      }
    };
    window.addEventListener("toyverse-customer-profile-updated", onProfileUpdated);

    let active = true;
    void fetchCustomerSession().then(({ user }) => {
      if (!active) return;
      if (user && typeof user.name === "string") {
        setCustomer({ name: user.name });
        try { sessionStorage.setItem(HEADER_USER_CACHE_KEY, JSON.stringify({ name: user.name })); } catch {}
      } else {
        setCustomer(null);
        try { sessionStorage.removeItem(HEADER_USER_CACHE_KEY); } catch {}
      }
    });
    return () => {
      active = false;
      window.removeEventListener("toyverse-customer-profile-updated", onProfileUpdated);
    };
  }, []);
  async function logout() {
    const base = getStoreApiBase();
    clearCustomerSessionCache();
    try { sessionStorage.removeItem(HEADER_USER_CACHE_KEY); } catch {}
    if (!base) { restoreCartAfterLogout(); setCustomer(null); window.location.assign("/"); return; }
    try { await fetch(`${base}/api/store/auth/logout`, { method: "POST", credentials: "include" }); } finally { restoreCartAfterLogout(); setCustomer(null); window.location.assign("/"); }
  }

  return <>
    <div className="promo-bar">Phí giao hàng 30.000₫ · Miễn phí từ 999.000₫ · Đổi trả theo chính sách cửa hàng</div>
    <header className="site-header">
      <div className="site-header__top">
        <Link aria-label="TOYVERSE, về trang chủ" className="brand-lockup" href="/">
          <Image alt="" className="brand-mark" height={42} src="/local-media/brand/toyverse-emblem.png" width={42} />
          <span><strong>TOYVERSE</strong><small>COLLECT · BUILD · PLAY</small></span>
        </Link>
        <HeaderSearch />
        <CartLink />
        <button
          type="button"
          className="header-lookup"
          onClick={() => setLookupOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={lookupOpen}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" />
          </svg>
          <span className="header-lookup__long">Tra cứu đơn hàng</span>
          <span className="header-lookup__short">Tra cứu</span>
        </button>
        {customer ? (
          <div className="customer-session">
            <Link
              className="customer-session__greeting"
              href="/account/history"
              aria-label={`Chào ${customer.name}, xem tài khoản`}
            >
              <span className="customer-session__avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <circle cx="12" cy="8" r="3.2" />
                  <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
                </svg>
              </span>
              <span className="customer-session__name">Chào {customer.name}</span>
            </Link>
            <button
              type="button"
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="customer-session__logout"
              onClick={logout}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 17l5-5-5-5M15 12H3" />
                <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
              </svg>
            </button>
          </div>
        ) : (
          <Link className="auth-login-pill" href="/login">
            Đăng nhập
          </Link>
        )}
      </div>
      <nav aria-label="Điều hướng chính" className="desktop-nav">
        <Link aria-current={homeActive ? "page" : undefined} href="/">Trang chủ</Link>
        <Link aria-current={productActive ? "page" : undefined} href="/products">Sản phẩm</Link>
        <Link aria-current={supportActive ? "page" : undefined} href="/support">Hỗ trợ</Link>
      </nav>
    </header>
    <OrderLookupDialog open={lookupOpen} onClose={() => setLookupOpen(false)} />
  </>;
}
