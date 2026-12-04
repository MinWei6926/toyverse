"use client";

import { FormEvent, useState } from "react";
import { AddressFields } from "../../components/address-fields";
import { getStoreApiBase } from "../../lib/store-api";

export default function SupportPage() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const apiBase = getStoreApiBase();
    if (!apiBase) { setError("Dịch vụ hỗ trợ tạm thời gián đoạn. Vui lòng thử lại sau."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const addressText = [fields.get("streetAddress"), fields.get("provinceName"), fields.get("wardName")].filter(Boolean).join(", ");
      const response = await fetch(`${apiBase}/api/store/support`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: fields.get("name"), email: fields.get("email"), phone: fields.get("phone"), orderReference: fields.get("orderReference"), issue: fields.get("issue"), message: fields.get("message"), addressText }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa thể gửi yêu cầu.");
      setNotice(`Đã ghi nhận yêu cầu ${body.ticket.id}.`); form.reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa thể gửi yêu cầu hỗ trợ."); }
    finally { setBusy(false); }
  }
  return <main><section className="content-page" id="contact"><span className="eyebrow">LIÊN HỆ TOYVERSE</span><h1>Hỗ trợ khách hàng</h1><p>Điền thông tin để lưu yêu cầu hỗ trợ và theo dõi xử lý từ cửa hàng.</p>
    <form className="support-form" onSubmit={submit}>
      <label>Họ và tên *<input name="name" autoComplete="name" required maxLength={100}/></label><label>Email liên hệ *<input type="email" name="email" autoComplete="email" required maxLength={200}/></label><label>Số điện thoại *<input name="phone" autoComplete="tel" required pattern="[0-9+() .-]{9,20}"/></label><label>Tên / mã đơn hàng<input name="orderReference" maxLength={120}/></label>
      <label>Vấn đề cần hỗ trợ *<select name="issue" required defaultValue=""><option value="" disabled>Chọn vấn đề</option><option>Đơn hàng</option><option>Thanh toán</option><option>Giao hàng</option><option>Sản phẩm</option><option>Khác</option></select></label><label className="field-wide">Nội dung *<textarea name="message" rows={6} required minLength={10} maxLength={3000}/></label>
      <AddressFields prefix="support" required={false}/><label className="field-wide">Số nhà, tên đường<input name="streetAddress" autoComplete="street-address" maxLength={200}/></label>
      {notice && <p className="account-notice field-wide" role="status">{notice}</p>}{error && <p className="field-error field-wide" role="alert">{error}</p>}<button className="button button--primary" type="submit" disabled={busy}>{busy ? "Đang gửi…" : "Gửi yêu cầu hỗ trợ"}</button>
    </form>
  </section></main>;
}
