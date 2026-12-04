import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutPage } from "../../components/checkout-page";

export const metadata: Metadata = { title: "Thông tin giao nhận | TOYVERSE" };

export default function CheckoutRoute() {
  return <main className="commerce-page-wrap"><div className="commerce-shell"><nav className="commerce-breadcrumb" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><Link href="/cart">Túi hàng</Link><span>/</span><span>Thanh toán</span></nav><div className="commerce-heading"><div><span className="eyebrow">BƯỚC CUỐI TRƯỚC KHI ĐẶT HÀNG</span><h1>Thông tin nhận hàng</h1></div></div><CheckoutPage /></div></main>;
}
