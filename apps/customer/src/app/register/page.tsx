import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerAuthForm } from "../../components/customer-auth-form";
export const metadata: Metadata = { title: "Đăng ký tài khoản | TOYVERSE" };
export default function Page() { return <Suspense fallback={<main className="commerce-state" role="status">Đang tải đăng ký…</main>}><CustomerAuthForm mode="register" /></Suspense>; }
