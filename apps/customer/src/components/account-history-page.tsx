"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatVnd } from "../lib/catalog";
import {
  CANCEL_STATUS_LABELS,
  getStoreApiBase,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
} from "../lib/store-api";
import { AccountProfileForm, type CustomerAccountProfile } from "./account-profile-form";
import { restoreCartAfterLogout } from "./cart-store";
import { WishlistSection } from "./wishlist-section";
import { useWishlist } from "./wishlist-store";

type Order = {
  id: string; orderCode: string; createdAt: string; status: string; total: number; customerNote?: string | null;
  payment: { method: string; status: string } | null;
  items: Array<{ id: string; sku: string; productName: string; quantity: number; unitPrice: number; lineTotal: number }>;
  histories: Array<{ id: string; toStatus: string; note: string | null; createdAt: string }>;
  returnRequests: Array<{ id: string; status: string; reason: string }>;
  cancelRequest: { id: string; status: string; reason: string } | null;
};
type AccountUser = CustomerAccountProfile;

export function AccountHistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customer, setCustomer] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [returnTarget, setReturnTarget] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnNote, setReturnNote] = useState("");
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { count: wishlistCount, ready: wishlistReady } = useWishlist();
  const apiBase = getStoreApiBase();

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!apiBase) { setError("Dịch vụ tài khoản tạm thời gián đoạn. Vui lòng thử lại sau."); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const [ordersResponse, profileResponse] = await Promise.all([
        fetch(`${apiBase}/api/store/orders`, { credentials: "include", cache: "no-store", signal }),
        fetch(`${apiBase}/api/store/auth/me`, { credentials: "include", cache: "no-store", signal }),
      ]);
      if (signal?.aborted) return;
      if (ordersResponse.status === 401 || profileResponse.status === 401) { window.location.assign(`/login?next=${encodeURIComponent("/account/history")}`); return; }
      const [ordersBody, profileBody] = await Promise.all([ordersResponse.json(), profileResponse.json()]);
      if (signal?.aborted) return;
      if (!ordersResponse.ok) throw new Error(ordersBody?.error?.message ?? "Chưa thể tải lịch sử đơn.");
      if (!profileResponse.ok) throw new Error(profileBody?.error?.message ?? "Chưa thể tải hồ sơ.");
      setOrders(ordersBody.orders as Order[]); setCustomer(profileBody.user as AccountUser);
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : "Chưa thể tải lịch sử đơn.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const modalOpen = Boolean(returnTarget || cancelTarget);
  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReturnTarget(null);
        setCancelTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modalOpen]);

  async function confirmReceived(orderId: string) {
    if (!apiBase) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`${apiBase}/api/store/orders/${orderId}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm_received" }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa thể xác nhận đã nhận hàng.");
      setNotice("Đã cập nhật trạng thái đơn."); await load();
    } catch (err) { setNotice(err instanceof Error ? err.message : "Chưa thể cập nhật đơn."); }
    finally { setBusy(false); }
  }

  async function submitCancellation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancelTarget || !apiBase) return;
    const reason = cancelReason.trim();
    if (reason.length < 4) { setNotice("Vui lòng nhập lý do hủy tối thiểu 4 ký tự."); return; }
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`${apiBase}/api/store/orders/${cancelTarget.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "request_cancel", reason }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa thể gửi yêu cầu hủy.");
      setCancelTarget(null); setCancelReason("");
      setNotice(body.message ?? "Đã gửi yêu cầu hủy để cửa hàng xem xét."); await load();
    } catch (err) { setNotice(err instanceof Error ? err.message : "Chưa thể gửi yêu cầu hủy."); }
    finally { setBusy(false); }
  }

  async function requestReturn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!returnTarget || !apiBase) return;
    const form = new FormData(event.currentTarget);
    const items = returnTarget.items.map((item) => ({ orderItemId: item.id, quantity: Number(form.get(`quantity-${item.id}`)) || 0 })).filter((item) => item.quantity > 0);
    if (!items.length) { setNotice("Chọn số lượng cần gửi yêu cầu."); return; }
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`${apiBase}/api/store/returns`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: returnTarget.id, reason: returnReason, note: returnNote, items }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa thể gửi yêu cầu.");
      setReturnTarget(null); setReturnReason(""); setReturnNote(""); setNotice(body.message ?? "Đã gửi yêu cầu."); await load();
    } catch (err) { setNotice(err instanceof Error ? err.message : "Chưa thể gửi yêu cầu."); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { sessionStorage.removeItem("toyverse-header-user"); } catch {}
    if (!apiBase) { restoreCartAfterLogout(); window.location.assign("/"); return; }
    try {
      await fetch(`${apiBase}/api/store/auth/logout`, { method: "POST", credentials: "include" });
    } finally {
      restoreCartAfterLogout();
      window.location.assign("/");
    }
  }

  return <main className="commerce-page-wrap"><div className="commerce-shell">
    <nav className="commerce-breadcrumb" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Tài khoản</span></nav>
    <div className="account-page-heading"><div><span className="eyebrow">TÀI KHOẢN</span><h1>Thông tin tài khoản</h1><p>Hồ sơ nhận hàng và tiến trình đơn của bạn</p></div><button className="button button--secondary" type="button" onClick={logout}>Đăng xuất</button></div>
    <div className="account-layout"><aside className="account-sidebar"><div className="account-sidebar-user"><span aria-hidden="true">{customer?.name.slice(0, 1).toUpperCase() ?? "T"}</span><strong>{customer?.name ?? "Tài khoản"}</strong><small>{customer?.email ?? ""}</small></div><nav aria-label="Điều hướng tài khoản"><Link href="/account/profile">Thông tin cá nhân</Link><Link className="is-active" href="/account/history" aria-current="page">Lịch sử mua hàng</Link><a className="account-nav-wishlist" href="#wishlist"><span>Sản phẩm yêu thích</span><span className="account-nav-badge" aria-live="polite">{wishlistReady ? wishlistCount : "–"}</span></a></nav></aside><section className="account-main-content">
    {customer && <AccountProfileForm profile={customer} onUpdated={setCustomer} prefix="account-history-profile" />}
    <WishlistSection />
    <section className="account-recent-orders"><div className="account-orders-heading"><div><h2>Lịch sử mua hàng</h2><p>Đơn hàng gần đây và trạng thái cập nhật</p></div><span>{orders.length} đơn</span></div>
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {loading ? <div className="commerce-state" role="status">Đang tải đơn hàng…</div> : error ? <div className="commerce-empty" role="alert"><h2>Không tải được lịch sử đơn</h2><p>{error}</p><button className="button button--secondary" onClick={() => void load()}>Thử lại</button></div> : orders.length === 0 ? <section className="account-empty"><h2>Chưa có đơn hàng</h2><p>Đơn đã gửi thành công sẽ xuất hiện tại đây.</p><Link className="button button--primary" href="/products">Xem sản phẩm</Link></section> : <section className="account-order-list" aria-label="Danh sách đơn hàng">{orders.map((order) => <article className="account-order" key={order.id}>
      <header className="account-order__header"><div><span className="eyebrow">MÃ ĐƠN</span><h2><bdi>{order.orderCode}</bdi></h2><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleString("vi-VN")}</time></div><div className="account-order__totals"><span className="status-text">{ORDER_STATUS_LABELS[order.status] ?? order.status}</span><strong>{formatVnd(order.total)}</strong></div></header>
      <ul className="account-order__items">{order.items.map((line) => <li key={line.id}><span><b>{line.productName}</b><small><bdi>{line.sku}</bdi> · SL {line.quantity}</small></span><strong>{formatVnd(line.lineTotal)}</strong></li>)}</ul>
      <div className="account-order__meta"><span>Thanh toán: {PAYMENT_METHOD_LABELS[order.payment?.method ?? ""] ?? (order.payment?.method === "COD" ? "COD" : "Chuyển khoản QR")} · {PAYMENT_STATUS_LABELS[order.payment?.status ?? "PENDING"] ?? "Chờ đối soát"}</span></div>
      <ol className="order-timeline" aria-label="Tiến trình đơn hàng">{order.histories.map((entry) => <li key={entry.id}><span>{ORDER_STATUS_LABELS[entry.toStatus] ?? entry.toStatus}</span><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("vi-VN")}</time></li>)}</ol>
      <div className="account-order__actions">
        {order.status === "DELIVERED" && <button disabled={busy} className="button button--primary" onClick={() => void confirmReceived(order.id)}>Xác nhận đã nhận hàng</button>}
        {!order.cancelRequest && ["PENDING", "PACKING"].includes(order.status) && <button disabled={busy} className="text-button" onClick={() => { setCancelTarget(order); setCancelReason(""); }}>Gửi yêu cầu hủy</button>}
        {!["REQUESTED", "APPROVED", "RECEIVED", "INSPECTED", "REFUND_PENDING"].some((status) => order.returnRequests.some((request) => request.status === status)) && ["DELIVERED", "COMPLETED"].includes(order.status) && <button className="text-button account-return-button" onClick={() => setReturnTarget(order)}>Gửi yêu cầu đổi trả</button>}
      </div>
      {order.cancelRequest && <p className="account-notice">Yêu cầu hủy: {CANCEL_STATUS_LABELS[order.cancelRequest.status] ?? order.cancelRequest.status}</p>}
      {order.returnRequests.map((request) => <p className="account-notice" key={request.id}>Yêu cầu đổi trả: {RETURN_STATUS_LABELS[request.status] ?? request.status} · {RETURN_REASON_LABELS[request.reason] ?? request.reason}</p>)}
    </article>)}</section>}
    </section></section></div>
    {cancelTarget && <div className="account-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCancelTarget(null); }}><section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-title"><button className="account-modal-close" type="button" onClick={() => setCancelTarget(null)} aria-label="Đóng">Đóng</button><h2 id="cancel-title">Yêu cầu hủy đơn · <bdi>{cancelTarget.orderCode}</bdi></h2><p>Yêu cầu hủy sẽ được gửi đến cửa hàng để xem xét trước khi đơn bàn giao vận chuyển.</p><form onSubmit={submitCancellation}><label>Lý do hủy *<textarea rows={3} required minLength={4} maxLength={500} placeholder="Nhập lý do hủy đơn (tối thiểu 4 ký tự)…" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} /></label><div className="account-modal-actions"><button type="button" className="button button--secondary" onClick={() => setCancelTarget(null)}>Đóng</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Đang gửi…" : "Gửi yêu cầu hủy"}</button></div></form></section></div>}
    {returnTarget && <div className="account-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReturnTarget(null); }}><section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="return-title"><button className="account-modal-close" type="button" onClick={() => setReturnTarget(null)} aria-label="Đóng">Đóng</button><h2 id="return-title">Yêu cầu đổi trả · <bdi>{returnTarget.orderCode}</bdi></h2><p>Cửa hàng sẽ tiếp nhận và kiểm tra yêu cầu đổi trả của bạn theo chính sách hiện hành.</p><form onSubmit={requestReturn}><fieldset><legend>Sản phẩm và số lượng</legend>{returnTarget.items.map((item) => <label className="return-item-choice" key={item.id}><span>{item.productName}<small>Đã mua: {item.quantity}</small></span><input aria-label={`Số lượng yêu cầu đổi trả ${item.productName}`} type="number" name={`quantity-${item.id}`} min="0" max={item.quantity} defaultValue="0" /></label>)}</fieldset><label>Lý do *<select required value={returnReason} onChange={(event) => setReturnReason(event.target.value)}><option value="">Chọn lý do</option><option value="DAMAGED">Hàng bị hư hỏng</option><option value="WRONG_ITEM">Nhận sai sản phẩm</option><option value="OTHER">Lý do khác</option></select></label><label>Chi tiết<textarea rows={3} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} /></label><div className="account-modal-actions"><button type="button" className="button button--secondary" onClick={() => setReturnTarget(null)}>Hủy</button><button className="button button--primary" disabled={busy}>{busy ? "Đang gửi…" : "Gửi yêu cầu"}</button></div></form></section></div>}
  </div></main>;
}
