import type { Metadata } from "next";
import { CartPage } from "../../components/cart-page";

export const metadata: Metadata = { title: "Túi hàng | TOYVERSE" };

export default function CartRoute() {
  return <main className="commerce-page-wrap"><CartPage /></main>;
}
