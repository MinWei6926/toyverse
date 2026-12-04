"use client";
import { FormEvent, useState } from "react";

export default function AdminLoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Không thể đăng nhập.");
      window.location.assign("/");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể đăng nhập."); }
    finally { setBusy(false); }
  }
  return <main className="admin-login-page"><section className="admin-login-panel">
    <a className="admin-logo" href="/">T <span>toyverse<small>ADMIN CONSOLE</small></span></a>
    <p className="admin-eyebrow">TRUY CẬP VẬN HÀNH</p><h1>Đăng nhập Admin</h1>
    <p>Owner và nhân viên Sales đăng nhập bằng tài khoản được cấp quyền.</p>
    <form onSubmit={submit}>
      <label>Email *<input name="email" type="email" autoComplete="username" required /></label>
      <label>Mật khẩu *<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="admin-form-error" role="alert">{error}</p>}
      <button className="admin-primary-button" disabled={busy}>{busy ? "Đang xác thực…" : "Đăng nhập"}</button>
    </form>
    <p className="admin-login-help">Tài khoản chưa có mật khẩu cần liên kết kích hoạt một lần do Owner phát hành.</p>
  </section></main>;
}
