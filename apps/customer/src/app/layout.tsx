import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CartProvider } from "../components/cart-store";
import { WishlistProvider } from "../components/wishlist-store";
import { StoreHeader } from "../components/store-header";
import { StoreFooter } from "../components/store-footer";
import toyverseIcon from "./toyverse_icon.png";
import "./globals.css";
import "./storefront-enhancements.css";

export const metadata: Metadata = {
  title: "TOYVERSE — Thế giới mô hình và đồ sưu tầm",
  description: "Khám phá figure, mô hình lắp ráp, xe die-cast và thẻ bài tại TOYVERSE.",
  icons: { icon: toyverseIcon.src, shortcut: toyverseIcon.src, apple: toyverseIcon.src },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi">
      <body><CartProvider><WishlistProvider><StoreHeader />{children}<StoreFooter /></WishlistProvider></CartProvider></body>
    </html>
  );
}
