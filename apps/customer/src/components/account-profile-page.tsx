"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getStoreApiBase } from "../lib/store-api";
import { AccountProfileForm, type CustomerAccountProfile } from "./account-profile-form";
import { WishlistSection } from "./wishlist-section";

export function AccountProfilePage() {
  const [profile, setProfile] = useState<CustomerAccountProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const apiBase = getStoreApiBase();

  useEffect(() => {
    if (!apiBase) { setError("Dịch vụ tài khoản tạm thời gián đoạn. Vui lòng thử lại sau."); setLoading(false); return; }
    const controller = new AbortController();
    fetch(`${apiBase}/api/store/auth/me`, { credentials: "include", cache: "no-store", signal: controller.signal }).then(async (response) => {
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 401) { window.location.assign("/login?next=%2Faccount%2Fprofile"); return; }
      if (!response.ok) throw new Error(body?.error?.message ?? "Không tải được hồ sơ.");
      setProfile(body.user as CustomerAccountProfile);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Không tải được hồ sơ.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [apiBase]);

  return (
    <main className="commerce-page-wrap">
      <div className="commerce-shell">
        <nav className="commerce-breadcrumb" aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link>
          <span>/</span>
          <Link href="/account/history">Tài khoản</Link>
          <span>/</span>
          <span>Hồ sơ</span>
        </nav>
        <div className="account-page-heading">
          <div>
            <span className="eyebrow">THÔNG TIN CÁ NHÂN</span>
            <h1>Hồ sơ nhận hàng</h1>
            <p>Thông tin này dùng để hỗ trợ đặt hàng, tự động điền phiếu mua hàng và giao nhận.</p>
          </div>
          <Link className="button button--secondary" href="/account/history">Đơn hàng của tôi</Link>
        </div>
        {loading ? (
          <div className="commerce-state" role="status">Đang tải hồ sơ…</div>
        ) : error ? (
          <p className="form-alert" role="alert">{error}</p>
        ) : profile && (
          <>
            <AccountProfileForm profile={profile} onUpdated={setProfile} prefix="profile" standalone />
            <WishlistSection standalone />
          </>
        )}
      </div>
    </main>
  );
}
