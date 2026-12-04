"use client";

import Link from "next/link";
import { ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clearCustomerSessionCache, fetchCustomerSession } from "../lib/store-api";

export interface CartLineInput {
  sku: string;
  quantity: number;
}

interface CartStoreValue {
  items: CartLineInput[];
  ready: boolean;
  add: (sku: string, quantity?: number) => void;
  setQuantity: (sku: string, quantity: number) => void;
  remove: (sku: string) => void;
  clear: () => void;
  clearAfterOrder: () => void;
}

interface CartSnapshot {
  items: CartLineInput[];
  ready: boolean;
}

const GUEST_STORAGE_KEY = "toyverse-cart";
const PRE_LOGIN_SNAPSHOT_KEY = "toyverse-cart:pre-login-snapshot";
const ACTIVE_USER_KEY = "toyverse-cart:active-user";
const SESSION_STORAGE_PREFIX = "toyverse-cart:session:";

const listeners = new Set<() => void>();
const emptySnapshot: CartLineInput[] = Object.freeze([]) as unknown as CartLineInput[];
const serverSnapshot: CartSnapshot = Object.freeze({ items: emptySnapshot, ready: false });
let activeStorageKey = GUEST_STORAGE_KEY;
let snapshot: CartSnapshot = serverSnapshot;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((listener) => listener());
}

function normalize(value: unknown): CartLineInput[] {
  if (!Array.isArray(value)) return [];
  const lines = new Map<string, number>();
  for (const item of value) {
    const sku = typeof item?.sku === "string" ? item.sku : typeof item?.id === "string" ? item.id : "";
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(sku)) continue;
    const quantity = Number(item.quantity ?? item.qty);
    if (!Number.isInteger(quantity) || quantity < 1) continue;
    lines.set(sku, Math.min(99, (lines.get(sku) ?? 0) + quantity));
  }
  return [...lines].map(([sku, quantity]) => ({ sku, quantity }));
}

function readStorage(key: string): CartLineInput[] {
  try {
    const raw = localStorage.getItem(key);
    return normalize(raw ? JSON.parse(raw) : []);
  } catch {
    try { localStorage.removeItem(key); } catch {}
    return [];
  }
}

function writeStorage(key: string, items: CartLineInput[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {}
}

function sessionKeyFor(userId: string) {
  return `${SESSION_STORAGE_PREFIX}${userId}`;
}

function getStoredActiveUser(): string | null {
  try {
    const id = localStorage.getItem(ACTIVE_USER_KEY)?.trim();
    return id ? id : null;
  } catch {
    return null;
  }
}

function publish(next: CartLineInput[]) {
  snapshot = { items: normalize(next), ready: true };
  writeStorage(activeStorageKey, snapshot.items);
  notify();
}

function initialize() {
  if (snapshot.ready) return;
  const activeUserId = getStoredActiveUser();
  activeStorageKey = activeUserId ? sessionKeyFor(activeUserId) : GUEST_STORAGE_KEY;
  snapshot = { items: readStorage(activeStorageKey), ready: true };
  notify();
}

/**
 * Snapshot the pre-login guest cart and enter a dedicated session cart for the
 * logged-in customer so edits persist during the session without mutating the
 * initial pre-login state.
 */
export function prepareCartForLogin(userId: string) {
  const cleanId = userId.trim();
  if (!cleanId) return;
  const previousActiveUser = getStoredActiveUser();
  const targetSessionKey = sessionKeyFor(cleanId);

  if (previousActiveUser !== cleanId) {
    // Capture the untouched initial guest cart once before entering logged-in state.
    const initialGuestCart = previousActiveUser
      ? readStorage(PRE_LOGIN_SNAPSHOT_KEY)
      : readStorage(GUEST_STORAGE_KEY);
    writeStorage(PRE_LOGIN_SNAPSHOT_KEY, initialGuestCart);

    if (previousActiveUser) {
      try { localStorage.removeItem(sessionKeyFor(previousActiveUser)); } catch {}
    }

    // Start the new login session with the initial pre-login items.
    writeStorage(targetSessionKey, initialGuestCart);
    try { localStorage.setItem(ACTIVE_USER_KEY, cleanId); } catch {}
  }

  activeStorageKey = targetSessionKey;
  snapshot = { items: readStorage(targetSessionKey), ready: true };
  notify();
}

/**
 * Restore the cart back to its initial pre-login state (or empty initial cart)
 * and discard any items added/edited during the logged-in session.
 */
export function restoreCartAfterLogout() {
  const activeUserId = getStoredActiveUser();
  const hasPreLoginSnapshot = (() => {
    try { return localStorage.getItem(PRE_LOGIN_SNAPSHOT_KEY) !== null; } catch { return false; }
  })();
  const initialCart = hasPreLoginSnapshot ? readStorage(PRE_LOGIN_SNAPSHOT_KEY) : readStorage(GUEST_STORAGE_KEY);

  if (activeUserId) {
    try { localStorage.removeItem(sessionKeyFor(activeUserId)); } catch {}
  }
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
    localStorage.removeItem(PRE_LOGIN_SNAPSHOT_KEY);
  } catch {}

  clearCustomerSessionCache();
  activeStorageKey = GUEST_STORAGE_KEY;
  writeStorage(GUEST_STORAGE_KEY, initialCart);
  snapshot = { items: initialCart, ready: true };
  notify();
}

function syncLoggedInSession(userId: string) {
  const cleanId = userId.trim();
  if (!cleanId) return;
  const currentActiveUser = getStoredActiveUser();
  const targetSessionKey = sessionKeyFor(cleanId);

  if (currentActiveUser === cleanId) {
    activeStorageKey = targetSessionKey;
    const stored = readStorage(targetSessionKey);
    snapshot = { items: stored, ready: true };
    notify();
    return;
  }

  prepareCartForLogin(cleanId);
}

const cartActions = {
  add(sku: string, quantity = 1) { publish([...snapshot.items, { sku, quantity }]); },
  setQuantity(sku: string, quantity: number) { publish(quantity < 1 ? snapshot.items.filter((item) => item.sku !== sku) : snapshot.items.map((item) => item.sku === sku ? { ...item, quantity } : item)); },
  remove(sku: string) { publish(snapshot.items.filter((item) => item.sku !== sku)); },
  clear() { publish([]); },
  clearAfterOrder() {
    if (getStoredActiveUser()) {
      writeStorage(PRE_LOGIN_SNAPSHOT_KEY, []);
    }
    publish([]);
  },
};

export function CartProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initialize();

    const syncFromAnotherTab = (event: StorageEvent) => {
      if (event.key !== activeStorageKey && event.key !== ACTIVE_USER_KEY && event.key !== GUEST_STORAGE_KEY) return;
      const activeUserId = getStoredActiveUser();
      activeStorageKey = activeUserId ? sessionKeyFor(activeUserId) : GUEST_STORAGE_KEY;
      snapshot = { items: readStorage(activeStorageKey), ready: true };
      notify();
    };
    window.addEventListener("storage", syncFromAnotherTab);

    let active = true;
    void fetchCustomerSession().then(({ status, user }) => {
      if (!active) return;
      if (status === 401) {
        if (getStoredActiveUser()) restoreCartAfterLogout();
        return;
      }
      if (user?.id) syncLoggedInSession(user.id);
    });

    return () => {
      active = false;
      window.removeEventListener("storage", syncFromAnotherTab);
    };
  }, []);
  return children;
}

export function useCart() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return { ...state, ...cartActions } satisfies CartStoreValue;
}

export function CartLink() {
  const { items, ready } = useCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return <Link className="header-action" href="/cart" aria-label={`Giỏ hàng, ${ready ? count : 0} sản phẩm`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 1.9-1.4L22 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg><span className="header-action__label">Giỏ hàng</span><span className="header-action__count" aria-live="polite">{ready ? count : "–"}</span></Link>;
}

export function AddToCartButton({ sku, quantity = 1, disabled = false, className = "text-button" }: { sku: string; quantity?: number; disabled?: boolean; className?: string }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return (
    <button
      className={className}
      type="button"
      disabled={disabled}
      onClick={() => {
        add(sku, quantity);
        setAdded(true);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          setAdded(false);
          timerRef.current = null;
        }, 1600);
      }}
    >
      {added ? "Đã thêm vào túi" : "Thêm vào túi"}
    </button>
  );
}
