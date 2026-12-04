"use client";
import { useCallback, useEffect, useState } from "react";
import { useAdminSession } from "./admin-session-provider";
import { AdminShell } from "./admin-shell";

type Row = Record<string, string | number | boolean | null>;
type Config = { path: string; title: string; eyebrow: string; description: string; endpoint: string; collection: string; columns: Array<[string, string]> };
const configs: Record<string, Config> = {
  products: { path: "/products", title: "Quản lý sản phẩm", eyebrow: "CATALOG", description: "Danh sách sản phẩm và mức giá đang áp dụng tại cửa hàng.", endpoint: "/api/store/products?pageSize=100", collection: "products", columns: [["name", "Sản phẩm"], ["sku", "SKU"], ["brand", "Thương hiệu"], ["category", "Danh mục"], ["price", "Giá đang bán"], ["oldPrice", "Giá gốc"], ["sale", "Giảm (%)"], ["dataStatus", "Dữ liệu"]] },
  lookup: { path: "/product-lookup", title: "Tra cứu sản phẩm", eyebrow: "SALES", description: "Tra cứu nhanh danh mục và giá bán. Không hiển thị giá vốn.", endpoint: "/api/store/products?pageSize=100", collection: "products", columns: [["name", "Sản phẩm"], ["sku", "SKU"], ["brand", "Thương hiệu"], ["category", "Danh mục"], ["price", "Giá bán"], ["dataStatus", "Dữ liệu"]] },
  customers: { path: "/customers", title: "Khách hàng", eyebrow: "CUSTOMER", description: "Danh sách tài khoản khách hàng và số lượng đơn đã đặt.", endpoint: "/api/admin/customers", collection: "customers", columns: [["name", "Khách hàng"], ["email", "Email"], ["phone", "Điện thoại"], ["orderCount", "Số đơn"], ["createdAt", "Ngày tạo"]] },
  audit: { path: "/audit", title: "Nhật ký hoạt động", eyebrow: "AUDIT", description: "Lịch sử thao tác quản trị trên hệ thống; chỉ Owner được truy cập.", endpoint: "/api/admin/audit", collection: "events", columns: [["action", "Thao tác"], ["entity", "Đối tượng"], ["entityId", "Mã đối tượng"], ["actorName", "Người thực hiện"], ["createdAt", "Thời điểm"]] },
};
function display(row: Row, key: string) {
  const value = row[key];
  if (value == null || value === "") return "—";
  if (key === "price" || key === "oldPrice") return `${new Intl.NumberFormat("vi-VN").format(Number(value))}₫`;
  if (key === "sale") return `${Number(value)}%`;
  if (key === "createdAt") return new Date(String(value)).toLocaleDateString("vi-VN");
  if (typeof value === "object") return "—";
  return String(value);
}

export function AdminDataPage({ kind }: { kind: keyof typeof configs }) {
  const config = configs[kind];
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [activation, setActivation] = useState<{ id: string; url: string } | null>(null);
  const [activationError, setActivationError] = useState("");
  const { user, checked } = useAdminSession();
  const isOwner = user?.role === "OWNER";
  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading"); setError("");
    try {
      const response = await fetch(config.endpoint, { credentials: "include", cache: "no-store", signal });
      const body = await response.json();
      if (signal?.aborted) return;
      if (!response.ok) throw new Error(body.error?.message ?? "Không thể tải dữ liệu.");
      const items = body[config.collection] ?? [];
      const normalized = items.map((item: Record<string, unknown>) => ({ ...item, brand: typeof item.brand === "object" && item.brand ? (item.brand as { name?: string }).name : item.brand, category: typeof item.category === "object" && item.category ? (item.category as { name?: string }).name : item.category, actorName: typeof item.actor === "object" && item.actor ? (item.actor as { name?: string }).name : "Hệ thống" })) as Row[];
      setRows(normalized); setState("ready");
    } catch (cause) {
      if (!signal?.aborted) { setError(cause instanceof Error ? cause.message : "Lỗi kết nối."); setState("error"); }
    }
  }, [config.collection, config.endpoint]);
  useEffect(() => {
    if (!checked || !user) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [checked, load, user]);
  async function issueActivation(row: Row) {
    setActivationError(""); setActivation(null);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(String(row.id))}/activation`, { method: "POST", credentials: "include", cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Không thể phát hành liên kết.");
      setActivation({ id: String(row.id), url: body.activationUrl });
    } catch (cause) { setActivationError(cause instanceof Error ? cause.message : "Không thể phát hành liên kết."); }
  }
  const showPasswordActions = kind === "customers" && isOwner;
  return <AdminShell active={config.path}><div className="admin-heading"><div><small>{config.eyebrow}</small><h1>{config.title}</h1><p>{config.description}</p></div></div>{state === "loading" ? <div className="workflow-state" role="status">Đang tải dữ liệu…</div> : state === "error" ? <div className="workflow-state workflow-state--error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Thử lại</button></div> : rows.length === 0 ? <div className="workflow-empty" role="status">Chưa có dữ liệu.</div> : <div className="workflow-table-wrap"><table className="workflow-table"><thead><tr>{config.columns.map(([key, label]) => <th key={key}>{label}</th>)}{showPasswordActions && <th>MẬT KHẨU</th>}</tr></thead><tbody>{rows.map((row, index) => <tr key={String(row.id ?? row.sku ?? index)}>{config.columns.map(([key]) => <td key={key}>{display(row, key)}</td>)}{showPasswordActions && <td>{row.passwordSetupRequired ? <button type="button" className="workflow-action" onClick={() => void issueActivation(row)}>Phát hành link 24 giờ</button> : "Đã thiết lập"}{activation?.id === String(row.id) && <small className="activation-link">{activation.url}</small>}</td>}</tr>)}</tbody></table></div>}{activationError && <p className="workflow-notice" role="alert">{activationError}</p>}{showPasswordActions && <p className="table-footnote">Liên kết thiết lập mật khẩu chỉ hiển thị khi Owner vừa phát hành; hết hạn sau 24 giờ và chỉ dùng được một lần. Dữ liệu tài khoản không xuất hash hoặc token.</p>}</AdminShell>;
}
