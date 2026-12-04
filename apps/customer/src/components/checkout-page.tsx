"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { formatVnd } from "../lib/catalog";
import { useCheckoutQuote } from "../lib/checkout-quote";
import { type CustomerSessionUser, fetchCustomerSession, getStoreApiBase, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "../lib/store-api";
import { useCart } from "./cart-store";
import { AddressFields } from "./address-fields";

interface CreatedOrder {
  orderCode: string;
  total: number;
  paymentMethod: "COD" | "BANK";
  status: string;
  paymentStatus: string;
  message: string;
  transfer?: { bankId: string; bankName: string; accountNumber: string; accountName: string; amountVND: number; orderCode: string; qrImageUrl: string } | null;
}

export function CheckoutPage() {
  const { items, ready, clearAfterOrder } = useCart();
  const quote = useCheckoutQuote(ready ? items : []);
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "BANK">("COD");
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null);
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [prefillProfile, setPrefillProfile] = useState<CustomerSessionUser | null>(null);
  const touchedRef = useRef({ name: false, phone: false, email: false, streetAddress: false });
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchCustomerSession().then(({ user }) => {
      if (!active || !user) return;
      setPrefillProfile(user);
      setRecipientName((prev) => (!touchedRef.current.name && !prev.trim() ? user.name ?? "" : prev));
      setPhone((prev) => (!touchedRef.current.phone && !prev.trim() ? user.phone ?? "" : prev));
      setEmail((prev) => (!touchedRef.current.email && !prev.trim() ? user.email ?? "" : prev));
      setStreetAddress((prev) => (!touchedRef.current.streetAddress && !prev.trim() ? user.address?.streetAddress ?? "" : prev));
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const apiBase = getStoreApiBase();
    if (!apiBase) { setSubmitMessage("Dịch vụ đặt hàng tạm thời gián đoạn. Vui lòng thử lại sau."); return; }
    const fields = new FormData(event.currentTarget);
    setSubmitMessage("");
    setSubmitting(true);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch(`${apiBase}/api/store/orders`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.current },
        body: JSON.stringify({
          items, paymentMethod,
          shippingAddress: {
            recipientName: String(fields.get("name") ?? ""), phone: String(fields.get("phone") ?? ""), email: String(fields.get("email") ?? ""),
            provinceName: String(fields.get("provinceName") ?? ""), provinceCode: String(fields.get("provinceCode") ?? "") || undefined,
            wardName: String(fields.get("wardName") ?? ""), wardCode: String(fields.get("wardCode") ?? "") || undefined, streetAddress: String(fields.get("streetAddress") ?? ""),
          },
          note: String(fields.get("note") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message ?? "Chưa thể ghi nhận đơn hàng.");
      const order = result.order as Omit<CreatedOrder, "message">;
      setCreatedOrder({ ...order, message: typeof result.message === "string" ? result.message : "Đơn hàng đã được ghi nhận." });
      idempotencyKey.current = null;
      clearAfterOrder();
    } catch (error) {
      setSubmitMessage(error instanceof Error ? error.message : "Chưa thể gửi đơn. Vui lòng thử lại.");
    } finally { setSubmitting(false); }
  }

  if (!ready) return <div className="commerce-state" role="status">Đang đọc túi hàng…</div>;
  if (createdOrder) return <section className="checkout-confirmation" aria-labelledby="checkout-confirmation-title"><span className="eyebrow">ĐƠN ĐÃ ĐƯỢC GHI NHẬN</span><h2 id="checkout-confirmation-title">Mã đơn <bdi>{createdOrder.orderCode}</bdi></h2><p>{createdOrder.message}</p><dl><div><dt>Trạng thái đơn</dt><dd>{ORDER_STATUS_LABELS[createdOrder.status] ?? createdOrder.status}</dd></div><div><dt>Trạng thái thanh toán</dt><dd>{createdOrder.paymentStatus === "PENDING" ? "Chờ cửa hàng đối soát thủ công" : (PAYMENT_STATUS_LABELS[createdOrder.paymentStatus] ?? createdOrder.paymentStatus)}</dd></div><div><dt>Tổng tiền</dt><dd>{formatVnd(createdOrder.total)}</dd></div></dl>
    {createdOrder.paymentMethod === "BANK" && createdOrder.transfer && <TransferInstructions transfer={createdOrder.transfer} />}
    {createdOrder.paymentMethod === "BANK" && !createdOrder.transfer && <p className="form-alert" role="alert">Đơn đang chờ đối soát. Mã QR chuyển khoản tạm thời chưa khả dụng; vui lòng liên hệ cửa hàng và cung cấp mã đơn.</p>}
    <Link className="button button--primary" href="/account/history">Xem lịch sử đơn hàng</Link></section>;
  if (!items.length) return <div className="commerce-empty"><h2>Chưa có sản phẩm để thanh toán</h2><p>Thêm sản phẩm vào túi hàng trước khi nhập thông tin giao nhận.</p><Link className="button button--primary" href="/products">Xem sản phẩm</Link></div>;

  return <form className="checkout-layout" onSubmit={submit}>
    <section className="checkout-form-panel"><h2>Thông tin nhận hàng</h2>
      {prefillProfile && <p className="checkout-prefill-banner" role="status">Đã tự động điền thông tin từ tài khoản <strong>{prefillProfile.name}</strong>. Bạn có thể chỉnh sửa trực tiếp cho đơn này hoặc <Link href="/account/profile">cập nhật hồ sơ mặc định</Link>.</p>}
      <div className="checkout-fields"><label>Họ và tên *<input name="name" autoComplete="name" required minLength={2} value={recipientName} onChange={(event) => { touchedRef.current.name = true; setRecipientName(event.target.value); }} /></label><label>Số điện thoại *<input name="phone" autoComplete="tel" inputMode="tel" required pattern="[0-9+() .-]{9,20}" value={phone} onChange={(event) => { touchedRef.current.phone = true; setPhone(event.target.value); }} /></label><label className="field-wide">Email nhận thông báo <span>(không bắt buộc)</span><input name="email" type="email" autoComplete="email" value={email} onChange={(event) => { touchedRef.current.email = true; setEmail(event.target.value); }} /></label>
        <AddressFields prefix="checkout" provinceName={prefillProfile?.address?.provinceName ?? ""} provinceCode={prefillProfile?.address?.provinceCode ?? ""} wardName={prefillProfile?.address?.wardName ?? ""} wardCode={prefillProfile?.address?.wardCode ?? ""} /><label className="field-wide">Số nhà, tên đường *<input name="streetAddress" autoComplete="street-address" required value={streetAddress} onChange={(event) => { touchedRef.current.streetAddress = true; setStreetAddress(event.target.value); }} /></label><label className="field-wide">Ghi chú cho cửa hàng<textarea name="note" rows={3} /></label></div>
      <fieldset className="payment-options"><legend>Phương thức thanh toán</legend><label className={paymentMethod === "COD" ? "payment-choice is-selected" : "payment-choice"}><input type="radio" name="payment" value="COD" checked={paymentMethod === "COD"} onChange={() => setPaymentMethod("COD")} /><span><b>Thanh toán khi nhận hàng (COD)</b><small>Thanh toán tiền mặt trực tiếp khi nhận hàng.</small></span></label><label className={paymentMethod === "BANK" ? "payment-choice is-selected" : "payment-choice"}><input type="radio" name="payment" value="BANK" checked={paymentMethod === "BANK"} onChange={() => setPaymentMethod("BANK")} /><span><b>Chuyển khoản ngân hàng (QR)</b><small>Mã QR chuyển khoản theo đúng tổng tiền và mã đơn sẽ hiển thị sau khi đặt hàng; cửa hàng đối soát thủ công.</small></span></label></fieldset>
      {submitMessage && <p className="form-alert" role="alert">{submitMessage}</p>}
    </section>
    <aside className="quote-panel checkout-summary"><h2>Tóm tắt đơn hàng</h2>{quote.loading ? <p role="status">Đang tính tạm tính…</p> : quote.error ? <p className="field-error" role="alert">{quote.error}</p> : quote.quote ? <>
      <ul className="checkout-line-list">{quote.quote.lines.map((line) => <li key={line.sku}><span><b>{line.name}</b><small><bdi>{line.sku}</bdi> · SL {line.quantity}</small></span><strong>{formatVnd(line.lineTotal)}</strong></li>)}</ul>
      <dl><div><dt>Tạm tính</dt><dd>{formatVnd(quote.quote.subtotal)}</dd></div><div><dt>Phí giao hàng</dt><dd>{quote.quote.shippingFee === 0 ? "Miễn phí" : formatVnd(quote.quote.shippingFee)}</dd></div><div className="quote-total"><dt>Tổng thanh toán</dt><dd>{formatVnd(quote.quote.total)}</dd></div></dl>
        {quote.quote.blockers.length > 0 && <div className="quote-blocker" role="note">Một số sản phẩm tạm chưa sẵn sàng để đặt hàng. Vui lòng thử lại sau hoặc liên hệ cửa hàng.</div>}
      <button className="button button--primary checkout-submit" type="submit" disabled={submitting || !quote.quote.orderPlacementEnabled}>{submitting ? "Đang gửi đơn…" : "Đặt hàng"}</button>
      <p className="quote-help">Phí giao hàng chuẩn 30.000₫ · Miễn phí từ 999.000₫.</p>
    </> : <p>Đang tải tạm tính…</p>}</aside>
  </form>;
}

function TransferInstructions({ transfer }: { transfer: NonNullable<CreatedOrder["transfer"]> }) {
  const [copiedKey, setCopiedKey] = useState("");
  const [copied, setCopied] = useState("");
  const [qrUnavailable, setQrUnavailable] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  async function copy(label: string, value: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement("textarea");
        helper.value = value;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopiedKey(label);
      setCopied(`${label} đã được sao chép.`);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied("");
        setCopiedKey("");
        copyTimerRef.current = null;
      }, 2500);
    } catch {
      setCopied("Không thể truy cập clipboard trên trình duyệt này.");
    }
  }
  return <section className="transfer-instructions" aria-labelledby="transfer-instructions-title">
    <h3 id="transfer-instructions-title">Quét QR hoặc nhập thông tin chuyển khoản</h3>
    <div className="transfer-instructions__body">{qrUnavailable ? <p className="transfer-instructions__qr-error" role="status">Chưa tải được ảnh QR. Bạn vẫn có thể nhập các thông tin chuyển khoản bên cạnh.</p> : <img src={transfer.qrImageUrl} alt={`Mã QR chuyển ${formatVnd(transfer.amountVND)} với nội dung ${transfer.orderCode}`} width="220" height="220" onError={() => setQrUnavailable(true)} />}
      <dl><div><dt>Ngân hàng</dt><dd>{transfer.bankName}</dd></div><div><dt>Số tài khoản</dt><dd><bdi>{transfer.accountNumber}</bdi><button type="button" onClick={() => void copy("Số tài khoản", transfer.accountNumber)}>{copiedKey === "Số tài khoản" ? "Đã chép" : "Sao chép"}</button></dd></div><div><dt>Chủ tài khoản</dt><dd>{transfer.accountName}</dd></div><div><dt>Số tiền</dt><dd>{formatVnd(transfer.amountVND)}<button type="button" onClick={() => void copy("Số tiền", String(transfer.amountVND))}>{copiedKey === "Số tiền" ? "Đã chép" : "Sao chép"}</button></dd></div><div><dt>Nội dung chuyển khoản</dt><dd><bdi>{transfer.orderCode}</bdi><button type="button" onClick={() => void copy("Mã đơn", transfer.orderCode)}>{copiedKey === "Mã đơn" ? "Đã chép" : "Sao chép"}</button></dd></div></dl>
    </div>{copied && <p role="status">{copied}</p>}<p className="transfer-instructions__note">Không bấm xác nhận đã thanh toán tại đây. Cửa hàng chỉ cập nhật trạng thái sau khi đối soát giao dịch.</p>
  </section>;
}
