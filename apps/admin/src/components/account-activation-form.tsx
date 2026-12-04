"use client";
import { FormEvent, useState } from "react";

export function AccountActivationForm({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ email: string; role: string; loginUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirmPassword") ?? "")) { setError("Hai trường mật khẩu chưa khớp."); setBusy(false); return; }
    try {
      const response = await fetch("/api/auth/activate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Không thể kích hoạt tài khoản.");
      setSuccess({ ...body.user, loginUrl: body.loginUrl });
      event.currentTarget.reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể kích hoạt tài khoản."); }
    finally { setBusy(false); }
  }
  return <main className="admin-login-page"><section className="admin-login-panel"><a className="admin-logo" href="/">T <span>toyverse<small>ADMIN CONSOLE</small></span></a><p className="admin-eyebrow">KÍCH HOẠT TÀI KHOẢN</p><h1>Thiết lập mật khẩu</h1>{success ? <div className="workflow-empty" role="status"><p>Đã thiết lập mật khẩu cho {success.email}.</p><a className="admin-primary-button" href={success.loginUrl}>Đi tới đăng nhập</a></div> : <><p>Liên kết chỉ dùng một lần, hết hạn sau 24 giờ. Mật khẩu cần ít nhất 8 ký tự.</p><form onSubmit={submit}><label>Mật khẩu mới *<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={100} required /></label><label>Nhập lại mật khẩu *<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={100} required /></label>{error && <p className="admin-form-error" role="alert">{error}</p>}<button className="admin-primary-button" disabled={busy || token.length < 32}>{busy ? "Đang thiết lập…" : "Thiết lập mật khẩu"}</button></form>{token.length < 32 && <p role="alert" className="admin-form-error">Thiếu token hợp lệ. Hãy nhờ Owner phát hành liên kết mới.</p>}<a href="/login">Quay lại đăng nhập</a></>}</section></main>;
}
