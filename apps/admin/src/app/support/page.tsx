"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminSession } from "../../components/admin-session-provider";
import { AdminShell } from "../../components/admin-shell";

type Ticket = { id: string; customerName: string; email: string; phone: string; orderReference: string | null; addressText: string | null; issue: string; message: string; status: string; staffResponse: string | null; createdAt: string };
const labels: Record<string, string> = { OPEN: "Mới", IN_PROGRESS: "Đang xử lý", RESOLVED: "Đã phản hồi", CLOSED: "Đã đóng" };

export default function SupportPage() {
  const { user, checked } = useAdminSession();
  const [tickets, setTickets] = useState<Ticket[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [busy, setBusy] = useState(""); const [notice, setNotice] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/support", { credentials: "include", cache: "no-store", signal });
      const body = await response.json();
      if (signal?.aborted) return;
      if (!response.ok) throw new Error(body?.error?.message ?? "Chưa tải được yêu cầu.");
      setTickets(body.tickets);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Chưa tải được yêu cầu.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!checked || !user) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [checked, load, user]);
  async function update(event: React.FormEvent<HTMLFormElement>, ticket: Ticket) { event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(ticket.id); setNotice(""); try { const response = await fetch("/api/admin/support", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ticket.id, status: data.get("status"), staffResponse: data.get("staffResponse") }) }); const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? "Chưa cập nhật được."); setNotice(`Đã lưu phản hồi cho ${ticket.customerName}.`); await load(); } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Chưa cập nhật được."); } finally { setBusy(""); } }
  return <AdminShell active="/support"><div className="admin-heading"><div><small>CHĂM SÓC KHÁCH HÀNG</small><h1>Yêu cầu hỗ trợ</h1><p>Yêu cầu khách gửi được lưu tại hệ thống; phản hồi và trạng thái có nhật ký.</p></div></div>{notice && <p role="status" className="workflow-notice">{notice}</p>}{loading ? <div className="workflow-state" role="status">Đang tải yêu cầu…</div> : error ? <section role="alert" className="workflow-empty"><p>{error}</p><button onClick={() => void load()}>Thử lại</button></section> : tickets.length === 0 ? <p className="workflow-empty">Chưa có yêu cầu hỗ trợ.</p> : <div className="workflow-record-list">{tickets.map((ticket) => <article className="workflow-record" key={ticket.id}><header><div><strong>{ticket.customerName} · {ticket.issue}</strong><small>{ticket.email} · {ticket.phone} · {new Date(ticket.createdAt).toLocaleString("vi-VN")}</small></div><span className="status-text">{labels[ticket.status] ?? ticket.status}</span></header><p><b>Đơn hàng:</b> {ticket.orderReference || "Không cung cấp"}</p>{ticket.addressText && <p><b>Địa chỉ:</b> {ticket.addressText}</p>}<p>{ticket.message}</p><form className="workflow-form-grid" onSubmit={(event) => void update(event, ticket)}><label>Trạng thái *<select name="status" required defaultValue={ticket.status}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Phản hồi<textarea name="staffResponse" defaultValue={ticket.staffResponse ?? ""} rows={3} maxLength={3000}/></label><button disabled={busy === ticket.id}>{busy === ticket.id ? "Đang lưu…" : "Lưu cập nhật"}</button></form></article>)}</div>}</AdminShell>;
}
