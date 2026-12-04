"use client";

import { usePathname } from "next/navigation";
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  assignedRoles: string[];
};

interface AdminSessionContextValue {
  user: AdminUser | null;
  permissions: string[];
  checked: boolean;
  collapsed: boolean;
  setCollapsed: (updater: boolean | ((prev: boolean) => boolean)) => void;
  clearSession: () => void;
}

const AdminSessionContext = createContext<AdminSessionContextValue | null>(null);
const PUBLIC_ADMIN_PATHS = new Set(["/login", "/activate"]);

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (PUBLIC_ADMIN_PATHS.has(pathname) || fetchedRef.current) return;
    fetchedRef.current = true;
    const controller = new AbortController();
    fetch("/api/auth/me", { credentials: "include", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (controller.signal.aborted || !response.ok) return;
        const body = await response.json();
        if (controller.signal.aborted) return;
        setUser(body.user as AdminUser);
        setPermissions(Array.isArray(body.permissions) ? body.permissions : []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setChecked(true);
      });
    return () => controller.abort();
  }, [pathname]);

  const clearSession = useCallback(() => {
    fetchedRef.current = false;
    setUser(null);
    setPermissions([]);
    setChecked(true);
  }, []);

  return (
    <AdminSessionContext.Provider value={{ user, permissions, checked, collapsed, setCollapsed, clearSession }}>
      {children}
    </AdminSessionContext.Provider>
  );
}

export function useAdminSession() {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) {
    throw new Error("useAdminSession must be used within AdminSessionProvider");
  }
  return ctx;
}
