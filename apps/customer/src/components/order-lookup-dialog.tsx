"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { formatVnd } from "../lib/catalog";
import { getStoreApiBase, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "../lib/store-api";

interface LookupOrder {
  orderCode: string;
  status: string;
  createdAt: string;
  total: number;
  carrier?: string | null;
  trackingCode?: string | null;
  payment: { method: string; status: string } | null;
  items: Array<{ id: string; productName: string; quantity: number; lineTotal: number }>;
  histories: Array<{ id: string; toStatus: string; note: string | null; createdAt: string }>;
}

export function OrderLookupDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [orderCode, setOrderCode] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<LookupOrder | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedCode = orderCode.trim();
    const trimmedContact = contact.trim();
    if (!trimmedCode || !trimmedContact) {
      setError("Vui lòng nhập đầy đủ mã đơn hàng và số điện thoại hoặc email đặt hàng.");
      setOrder(null);
      return;
    }

    const base = getStoreApiBase();
    if (!base) {
      setError("Chưa kết nối được hệ thống tra cứu đơn hàng. Bạn có thể đăng nhập để xem lịch sử đơn hoặc thử lại sau.");
      setOrder(null);
      return;
    }

    setLoading(true);
    setError("");
    setOrder(null);
    try {
      const response = await fetch(`${base}/api/store/orders/lookup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderCode: trimmedCode, contact: trimmedContact }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? "Không tìm thấy đơn hàng khớp với thông tin đã nhập.");
        return;
      }
      setOrder(data.order as LookupOrder);
    } catch {
      setError("Không thể kết nối hệ thống tra cứu lúc này. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="account-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="account-modal lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-lookup-title"
      >
        <div className="lookup-modal__head">
          <div>
            <span className="eyebrow">THEO DÕI ĐƠN HÀNG</span>
            <h2 id="order-lookup-title">Tra cứu đơn hàng</h2>
          </div>
          <button
            type="button"
            className="lookup-modal__close"
            onClick={onClose}
            aria-label="Đóng hộp thoại tra cứu"
          >
            Đóng
          </button>
        </div>

        <p className="lookup-modal__intro">
          Nhập mã đơn hàng cùng số điện thoại hoặc email đã dùng khi đặt đơn để kiểm tra trạng thái thực tế.
        </p>

        <form className="lookup-form" onSubmit={handleSubmit}>
          <label>
            Mã đơn hàng *
            <input
              type="text"
              value={orderCode}
              onChange={(event) => setOrderCode(event.target.value)}
              placeholder="Ví dụ: TV-260401-ABCD1234"
              required
              autoFocus
            />
          </label>
          <label>
            Số điện thoại hoặc email đặt hàng *
            <input
              type="text"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="090xxxxxxx hoặc email@example.com"
              required
            />
          </label>
          <div className="lookup-form__actions">
            <button type="submit" className="button button--primary" disabled={loading}>
              {loading ? "Đang tra cứu…" : "Tra cứu trạng thái"}
            </button>
            <Link className="lookup-form__account-link" href="/login?next=%2Faccount%2Fhistory" onClick={onClose}>
              Đăng nhập xem tất cả đơn
            </Link>
          </div>
        </form>

        {error && (
          <p className="lookup-result__error" role="alert">
            {error}
          </p>
        )}

        {order && (
          <div className="lookup-result" aria-live="polite">
            <div className="lookup-result__summary">
              <div>
                <small>Mã đơn hàng</small>
                <strong><bdi>{order.orderCode}</bdi></strong>
              </div>
              <div>
                <small>Trạng thái hiện tại</small>
                <span className="lookup-result__badge">
                  {ORDER_STATUS_LABELS[order.status] ?? order.status}
                </span>
              </div>
              <div>
                <small>Tổng thanh toán</small>
                <strong>{formatVnd(order.total)}</strong>
              </div>
              {order.payment && (
                <div>
                  <small>Thanh toán</small>
                  <span>
                    {PAYMENT_METHOD_LABELS[order.payment.method] ?? order.payment.method} · {PAYMENT_STATUS_LABELS[order.payment.status] ?? order.payment.status}
                  </span>
                </div>
              )}
              {(order.carrier || order.trackingCode) && (
                <div>
                  <small>Vận chuyển</small>
                  <span>
                    {[order.carrier, order.trackingCode].filter(Boolean).join(" · ")}
                  </span>
                </div>
              )}
            </div>

            {order.items.length > 0 && (
              <div className="lookup-result__block">
                <h3>Sản phẩm trong đơn</h3>
                <ul>
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span>{item.productName} × {item.quantity}</span>
                      <strong>{formatVnd(item.lineTotal)}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {order.histories.length > 0 && (
              <div className="lookup-result__block">
                <h3>Cập nhật gần nhất</h3>
                <ul>
                  {order.histories.map((entry) => (
                    <li key={entry.id}>
                      <span>{ORDER_STATUS_LABELS[entry.toStatus] ?? entry.toStatus}{entry.note ? ` — ${entry.note}` : ""}</span>
                      <small>{new Date(entry.createdAt).toLocaleString("vi-VN")}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
