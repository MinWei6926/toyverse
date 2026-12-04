"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import { clearCustomerSessionCache, getStoreApiBase } from "../lib/store-api";
import { AddressFields } from "./address-fields";
import { prepareCartForLogin } from "./cart-store";

export function CustomerAuthForm({ mode }: { mode: "login" | "register" }) {
  const params = useSearchParams();
  const isRegister = mode === "register";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = params.get("next");
  const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account/history";
  const apiBase = getStoreApiBase();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!apiBase) { setError("Dịch vụ tài khoản tạm thời gián đoạn. Vui lòng thử lại sau."); return; }
    const fields = new FormData(event.currentTarget);
    if (isRegister && fields.get("password") !== fields.get("confirmPassword")) { setError("Mật khẩu xác nhận chưa trùng khớp."); return; }
    setBusy(true);
    const payload = isRegister ? {
      name: fields.get("name"), email: fields.get("email"), password: fields.get("password"), phone: fields.get("phone"),
      provinceName: fields.get("provinceName"), provinceCode: fields.get("provinceCode"), wardName: fields.get("wardName"), wardCode: fields.get("wardCode"), streetAddress: fields.get("streetAddress"),
    } : { identifier: fields.get("identifier"), password: fields.get("password") };
    try {
      const response = await fetch(`${apiBase}/api/store/auth/${isRegister ? "register" : "login"}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa thể đăng nhập.");
      clearCustomerSessionCache();
      if (typeof body?.user?.id === "string" && body.user.id.trim()) {
        prepareCartForLogin(body.user.id);
      }
      window.location.assign(destination);
    } catch (err) { setError(err instanceof Error ? err.message : "Yêu cầu chưa thành công."); }
    finally { setBusy(false); }
  }

  return <main className="commerce-page-wrap"><div className="commerce-shell auth-shell"><nav className="commerce-breadcrumb" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>{isRegister ? "Đăng ký" : "Đăng nhập"}</span></nav><section className="auth-panel"><div className="auth-panel__heading"><span className="eyebrow">TÀI KHOẢN TOYVERSE</span><h1>{isRegister ? "Tạo tài khoản" : "Đăng nhập"}</h1><p>{isRegister ? "Tạo hồ sơ để lưu thông tin nhận hàng và theo dõi lịch sử đơn hàng." : "Đăng nhập để xem đơn hàng và quản lý thông tin nhận hàng."}</p></div><form className="auth-form" onSubmit={submit}>
    {isRegister ? <><label>Họ và tên *<input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label><label>Email *<input name="email" type="email" autoComplete="email" required /></label><label>Số điện thoại *<input name="phone" autoComplete="tel" inputMode="tel" required pattern="[0-9+() .-]{9,20}" /></label><AddressFields prefix="register" /><label>Số nhà, tên đường *<input name="streetAddress" autoComplete="street-address" required /></label> </> : <label>Email hoặc tên đăng nhập *<input name="identifier" autoComplete="username" required /></label>}
    <label>Mật khẩu *<input name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} minLength={8} maxLength={100} required /></label>{isRegister && <label>Nhập lại mật khẩu *<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={100} required /></label>}
    {error && <p className="form-alert" role="alert">{error}</p>}<button className="button button--primary auth-submit" disabled={busy}>{busy ? "Đang xử lý…" : isRegister ? "Tạo tài khoản" : "Đăng nhập"}</button>
  </form><p className="auth-switch">{isRegister ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link href={isRegister ? "/login" : `/register?next=${encodeURIComponent(destination)}`}>{isRegister ? "Đăng nhập" : "Đăng ký"}</Link></p></section></div></main>;
}
