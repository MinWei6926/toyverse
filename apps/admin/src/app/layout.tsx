import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminSessionProvider } from "../components/admin-session-provider";
import toyverseIcon from "./toyverse_icon.png";
import "./globals.css";

export const metadata: Metadata = {
  title: "TOYVERSE Admin",
  description: "Quản trị catalog TOYVERSE.",
  icons: { icon: toyverseIcon.src, shortcut: toyverseIcon.src, apple: toyverseIcon.src },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="vi"><body><AdminSessionProvider>{children}</AdminSessionProvider></body></html>;
}
