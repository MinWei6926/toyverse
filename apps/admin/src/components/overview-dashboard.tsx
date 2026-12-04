import Link from "next/link";
import { orderLifecycle } from "../lib/dashboard-data";
import type { getOwnerDashboardData, getSalesDashboardData } from "../lib/dashboard-data";

type OwnerData = Awaited<ReturnType<typeof getOwnerDashboardData>>;
type SalesData = Awaited<ReturnType<typeof getSalesDashboardData>>;
type Point = OwnerData["points"][number];

const money = (value: number | null) => value === null ? "Chưa có dữ liệu xác nhận" : `${new Intl.NumberFormat("vi-VN").format(value)}₫`;
const dateTime = (value: Date) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(value);
const stateNames: Record<string, string> = Object.fromEntries(orderLifecycle.map(([key, label]) => [key, label]));

function DashboardGroup({ number, title, children }: { number: string; title: string; children: React.ReactNode }) {
  return <section className="overview-group" aria-labelledby={`overview-group-${number}`}><header><span>{number}</span><h2 id={`overview-group-${number}`}>{title}</h2></header>{children}</section>;
}

function Metric({ label, value, detail, href }: { label: string; value: string | number; detail: string; href?: string }) {
  const content = <><span>{label}</span><strong>{value}</strong><small>{detail}</small></>;
  return href ? <Link className="overview-metric" href={href}>{content}</Link> : <article className="overview-metric">{content}</article>;
}

function Chart({ title, caption, points, field, format }: { title: string; caption: string; points: Point[]; field: "orderCount" | "orderValueVND" | "revenueVND"; format: (value: number) => string }) {
  const max = Math.max(0, ...points.map((point) => point[field]));
  const total = points.reduce((sum, point) => sum + point[field], 0);
  return <article className="overview-chart">
    <header><div><h3>{title}</h3><p>{caption}</p></div><strong>{format(total)}</strong></header>
    {max === 0 ? <p className="overview-chart__empty">Chưa có giao dịch đủ điều kiện trong 14 ngày gần nhất.</p> : <div className="overview-chart__plot" role="img" aria-label={`${title} trong 14 ngày: ${points.map((point) => `${point.label}, ${format(point[field])}`).join("; ")}`}>
      {points.map((point) => <div className="overview-chart__day" key={point.date} title={`${point.label}: ${format(point[field])}`}>
        <span className="overview-chart__bar" style={{ height: `${Math.max(point[field] > 0 ? 5 : 0, point[field] / max * 100)}%` }} />
        <small>{point.label}</small>
      </div>)}
    </div>}
  </article>;
}

function StatusList({ statuses }: { statuses: Record<string, number> }) {
  const total = Object.values(statuses).reduce((sum, count) => sum + count, 0);
  return <div className="overview-status-grid">{orderLifecycle.map(([status, label]) => {
    const count = statuses[status] ?? 0;
    return <article className="overview-status" key={status}>
      <div><span>{label}</span><strong>{count}</strong></div>
      <span className="overview-status__track"><span style={{ width: `${total ? count / total * 100 : 0}%` }} /></span>
    </article>;
  })}</div>;
}

function TableFrame({ title, action, children }: { title: string; action?: { href: string; label: string }; children: React.ReactNode }) {
  return <section className="overview-table-card"><header><h3>{title}</h3>{action && <Link href={action.href}>{action.label}</Link>}</header>{children}</section>;
}

function OrderRows({ orders, owner = false }: { orders: OwnerData["orders"] | SalesData["orders"]; owner?: boolean }) {
  return orders.length ? <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Trạng thái</th>{owner && <th>Thanh toán</th>}<th>Tổng đơn</th><th>Thời điểm</th></tr></thead><tbody>{orders.map((order) => <tr key={order.orderCode}><td><bdi>{order.orderCode}</bdi></td><td>{order.recipientName}</td><td>{stateNames[order.status] ?? order.status}</td>{owner && <td>{order.payment ? `${order.payment.method === "COD" ? "COD" : "QR"} · ${order.payment.status === "PAID" ? "đã xác nhận" : "chờ đối soát"}` : "Chưa ghi nhận"}</td>}<td className="overview-money">{money(order.total)}</td><td>{dateTime(order.createdAt)}</td></tr>)}</tbody></table></div> : <p className="overview-empty">Chưa có đơn vận hành được xác minh trong hệ thống.</p>;
}

function Task({ label, count, href, detail }: { label: string; count: number; href: string; detail: string }) {
  return <Link className="overview-task" href={href}><span className="overview-task__count">{count}</span><span><strong>{label}</strong><small>{detail}</small></span><span aria-hidden="true">›</span></Link>;
}

export function OwnerOverview({ data }: { data: OwnerData }) {
  const costCoverage = data.costOfGoodsVND === null ? "Thiếu bằng chứng FIFO đầy đủ" : "FIFO có chứng từ và giá vốn đã xác nhận";
  return <div className="overview-page overview-page--owner">
    <div className="admin-heading"><div><small>OWNER · ĐIỀU HÀNH CỬA HÀNG</small><h1>Tổng quan</h1><p>Doanh thu, FIFO, thanh toán và công việc quản trị từ dữ liệu đã ghi nhận.</p></div><span className="overview-role-tag">OWNER VIEW</span></div>
    {data.sampleOrderCount > 0 && <p className="overview-data-note" role="note">{data.sampleOrderCount} đơn mẫu được loại khỏi các chỉ số vận hành.</p>}

    <DashboardGroup number="01" title="Các chỉ số tổng quan">
      <div className="overview-metrics overview-metrics--owner">
        <Metric label="Đơn vận hành" value={data.orderCount} detail="Không tính đơn mẫu" href="/orders" />
        <Metric label="Doanh thu hàng hóa đã thu" value={money(data.revenueVND)} detail="Đơn đã giao/hoàn tất, thanh toán xác nhận" href="/finance" />
        <Metric label="Giá vốn hàng đã bán" value={money(data.costOfGoodsVND)} detail={costCoverage} href="/inventory" />
        <Metric label="Lợi nhuận gộp" value={money(data.grossProfitVND)} detail="Chỉ hiện khi giá vốn FIFO đủ chứng từ" href="/finance" />
        <Metric label="Chờ đối soát" value={data.pendingBank + data.pendingCod} detail={`${data.pendingBank} chuyển khoản QR · ${data.pendingCod} COD`} href="/payments" />
      </div>
      <div className="overview-secondary-metrics"><span>{data.productCount} sản phẩm trong catalog</span><span>{data.outOfStockCount} sản phẩm hết tồn catalog</span><span>{data.unverifiedProductCount} sản phẩm/ảnh còn nhãn mẫu hoặc chưa xác minh</span><a href="/api/admin/export-xlsx" download>Xuất Excel PostgreSQL (21 sheet)</a></div>
    </DashboardGroup>

    <DashboardGroup number="02" title="Biểu đồ doanh thu và đơn hàng">
      <div className="overview-charts"><Chart title="Doanh thu hàng hóa đã thu" caption="Đơn giao thành công, thanh toán đã xác nhận · 14 ngày" points={data.points} field="revenueVND" format={money} /><Chart title="Đơn hàng mới" caption="Đơn hàng thực tế · 14 ngày" points={data.points} field="orderCount" format={(value) => `${value} đơn`} /></div>
      <p className="overview-footnote">Doanh thu không bao gồm đơn đang chờ thu; giá vốn và lợi nhuận chỉ được tính khi toàn bộ phân bổ FIFO có chứng từ hợp lệ và giá vốn xác nhận.</p>
    </DashboardGroup>

    <DashboardGroup number="03" title="Tình trạng đơn hàng">
      <StatusList statuses={data.statuses} />
    </DashboardGroup>

    <DashboardGroup number="04" title="Các bảng thông tin cần có">
      <div className="overview-tables overview-tables--owner">
        <TableFrame title="Đơn gần đây" action={{ href: "/orders", label: "Mở quản lý đơn" }}><OrderRows orders={data.orders} owner /></TableFrame>
        <TableFrame title="Lô FIFO có tồn thấp nhất" action={{ href: "/inventory", label: "Mở kho FIFO" }}>
          {data.lowLots.length ? <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Sản phẩm / lô</th><th>Còn</th><th>Giá vốn / đơn vị</th><th>Bằng chứng</th></tr></thead><tbody>{data.lowLots.map((lot) => { const sampleEvidence = lot.sourceDocumentReference?.startsWith("SAMPLE-"); const validEvidence = lot.costConfirmedAt && lot.sourceDocumentReference && !sampleEvidence; return <tr key={lot.lotCode}><td>{lot.product.sku}<small>{lot.lotCode}</small></td><td>{lot.quantityRemaining} / {lot.quantityReceived}</td><td className="overview-money">{money(lot.unitCost)}</td><td>{validEvidence ? lot.sourceDocumentReference : sampleEvidence ? "Chứng từ mẫu · chưa đủ điều kiện kế toán" : "Thiếu chứng từ hoặc xác nhận"}</td></tr>; })}</tbody></table></div> : <p className="overview-empty">Chưa có lô FIFO còn tồn.</p>}
        </TableFrame>
        <TableFrame title="Nhân sự và vai trò" action={{ href: "/roles", label: "Mở phân quyền" }}>
          <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Nhân viên</th><th>Vai trò</th><th>Tình trạng</th></tr></thead><tbody>{data.staff.map((member) => <tr key={member.email}><td>{member.name}<small>{member.email}</small></td><td>{member.role}{member.userRoles.length > 0 && ` · ${member.userRoles.map((item) => item.role.name).join(", ")}`}</td><td>{member.active ? "Đang hoạt động" : "Đã khóa"}</td></tr>)}</tbody></table></div>
        </TableFrame>
        <TableFrame title="Nhật ký hoạt động gần đây" action={{ href: "/audit", label: "Mở nhật ký" }}>
          {data.audit.length ? <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Thao tác</th><th>Người thực hiện</th><th>Đối tượng</th><th>Thời điểm</th></tr></thead><tbody>{data.audit.map((item, index) => <tr key={`${item.action}-${item.createdAt.toISOString()}-${index}`}><td>{item.action}</td><td>{item.actor?.name ?? "Hệ thống"}</td><td>{item.entity} · {item.entityId ?? "—"}</td><td>{dateTime(item.createdAt)}</td></tr>)}</tbody></table></div> : <p className="overview-empty">Chưa có nhật ký.</p>}
        </TableFrame>
      </div>
    </DashboardGroup>

    <DashboardGroup number="05" title="Thông báo và công việc cần chú ý">
      <div className="overview-tasks">
        <Task label="Chuyển khoản QR chờ đối soát" count={data.pendingBank} href="/payments" detail="Chỉ xác nhận PAID sau khi Owner kiểm tra giao dịch thực tế." />
        <Task label="COD chờ xác nhận thu" count={data.pendingCod} href="/payments" detail="Trạng thái thanh toán độc lập với trạng thái đơn hàng." />
        <Task label="Lô thiếu chứng từ hoặc xác nhận giá vốn" count={data.unconfirmedLots} href="/inventory" detail={`${data.lotCount} lô FIFO trong hệ thống; rà soát bằng chứng trước khi xuất kho.`} />
        <Task label="Yêu cầu hủy đang chờ" count={data.pendingCancellations} href="/orders" detail="Kiểm tra trước khi duyệt; hoàn tồn theo phân bổ FIFO." />
        <Task label="Yêu cầu đổi trả đang xử lý" count={data.openReturns} href="/returns" detail="Kiểm tra từng dòng hàng; không tự áp hạn đổi trả." />
        <Task label="Hoàn tiền chờ hoàn tất" count={data.pendingRefunds} href="/payments" detail="Ghi nhận hoàn tiền sau khi thực hiện ngoài hệ thống." />
        <Task label="Phiếu hỗ trợ cần phản hồi" count={data.openTickets} href="/support" detail="Hàng đợi OPEN và IN_PROGRESS." />
        <Task label="Nhân sự đang bị khóa" count={data.inactiveStaffCount} href="/roles" detail={`${data.activeStaffCount} tài khoản Owner/Staff đang hoạt động.`} />
      </div>
    </DashboardGroup>
  </div>;
}

export function SalesOverview({ data }: { data: SalesData }) {
  return <div className="overview-page overview-page--sales">
    <div className="admin-heading"><div><small>SALES · BÁN HÀNG & CHĂM SÓC KHÁCH</small><h1>Tổng quan bán hàng</h1><p>Đơn hàng, tra cứu catalog, khách hàng và yêu cầu hỗ trợ trong phạm vi Sales.</p></div><span className="overview-role-tag">SALES VIEW</span></div>
    {data.sampleOrderCount > 0 && <p className="overview-data-note" role="note">{data.sampleOrderCount} đơn mẫu được loại khỏi các chỉ số vận hành.</p>}
    <p className="overview-scope-note">Dashboard Sales không hiển thị doanh thu đã thu, giá vốn, lợi nhuận, đối soát, nhân sự hoặc nhật ký quản trị. Tổng tiền trong danh sách là giá trị đơn đặt, không xác nhận đã thanh toán.</p>

    <DashboardGroup number="01" title="Các chỉ số tổng quan">
      <div className="overview-metrics overview-metrics--sales">
        <Metric label="Đơn vận hành" value={data.orderCount} detail="Không tính đơn mẫu" href="/orders" />
        <Metric label="Tài khoản khách" value={data.customerCount} detail="Số tài khoản, không đồng nghĩa số người đã mua" href="/customers" />
        <Metric label="Sản phẩm tra cứu" value={data.productCount} detail="Catalog hiện còn nhãn mẫu/chưa xác minh" href="/product-lookup" />
        <Metric label="Hỗ trợ cần phản hồi" value={data.openTickets} detail="Hàng đợi OPEN và IN_PROGRESS" href="/support" />
      </div>
    </DashboardGroup>

    <DashboardGroup number="02" title="Biểu đồ doanh thu và đơn hàng">
      <div className="overview-charts"><Chart title="Giá trị đơn được tạo" caption="Giá trị đơn chưa đồng nghĩa tiền đã thu · 14 ngày" points={data.points} field="orderValueVND" format={money} /><Chart title="Đơn hàng mới" caption="Đơn hàng thực tế · 14 ngày" points={data.points} field="orderCount" format={(value) => `${value} đơn`} /></div>
    </DashboardGroup>

    <DashboardGroup number="03" title="Tình trạng đơn hàng"><StatusList statuses={data.statuses} /></DashboardGroup>

    <DashboardGroup number="04" title="Các bảng thông tin cần có">
      <div className="overview-tables">
        <TableFrame title="Đơn hàng gần đây" action={{ href: "/orders", label: "Mở danh sách đơn" }}><OrderRows orders={data.orders} /></TableFrame>
        <TableFrame title="Sản phẩm còn khả dụng" action={{ href: "/product-lookup", label: "Tra cứu sản phẩm" }}>
          {data.availableProducts.length ? <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Sản phẩm</th><th>Tồn catalog</th><th>Trạng thái dữ liệu</th></tr></thead><tbody>{data.availableProducts.map((product) => <tr key={product.sku}><td><bdi>{product.sku}</bdi><small>{product.name}</small></td><td>{product.stock}</td><td>{product.dataStatus} · tồn tham khảo</td></tr>)}</tbody></table></div> : <p className="overview-empty">Catalog chưa có sản phẩm đang khả dụng.</p>}
          <p className="overview-footnote">Tồn catalog không thay thế xác nhận FIFO. Đơn chỉ được tạo khi tồn lô có chứng từ và giá vốn đã xác nhận.</p>
        </TableFrame>
        <TableFrame title="Hỗ trợ khách hàng cần xử lý" action={{ href: "/support", label: "Mở hàng đợi hỗ trợ" }}>
          {data.supportTickets.length ? <div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Khách hàng</th><th>Vấn đề</th><th>Đơn tham chiếu</th><th>Trạng thái</th></tr></thead><tbody>{data.supportTickets.map((ticket, index) => <tr key={`${ticket.customerName}-${ticket.createdAt.toISOString()}-${index}`}><td>{ticket.customerName}</td><td>{ticket.issue}</td><td>{ticket.orderReference || "—"}</td><td>{ticket.status === "OPEN" ? "Mới" : "Đang xử lý"}</td></tr>)}</tbody></table></div> : <p className="overview-empty">Không có phiếu hỗ trợ đang chờ.</p>}
        </TableFrame>
      </div>
    </DashboardGroup>

    <DashboardGroup number="05" title="Thông báo và công việc cần chú ý">
      <div className="overview-tasks">
        <Task label="Đơn chờ xử lý" count={data.statuses.PENDING ?? 0} href="/orders" detail="Kiểm tra thông tin giao hàng và tiến hành chuẩn bị." />
        <Task label="Đơn đang chuẩn bị" count={data.statuses.PACKING ?? 0} href="/orders" detail="Hoàn thiện đóng gói trước khi bàn giao vận chuyển." />
        <Task label="Đơn đang giao" count={data.statuses.SHIPPING ?? 0} href="/orders" detail="Cập nhật tiến trình giao hàng theo thông tin thực tế." />
        <Task label="Sản phẩm hết tồn catalog" count={data.unavailableProducts} href="/product-lookup" detail="Catalog có nhãn mẫu; xác nhận tồn FIFO trước khi tư vấn bán." />
        <Task label="Phiếu hỗ trợ mở" count={data.openTickets} href="/support" detail="Phản hồi khách và cập nhật trạng thái xử lý." />
      </div>
    </DashboardGroup>
  </div>;
}
