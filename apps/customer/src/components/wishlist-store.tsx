"use client";

import { ReactNode, useEffect, useSyncExternalStore } from "react";
import { fetchCustomerSession } from "../lib/store-api";

interface WishlistSnapshot {
  skus: string[];
  ready: boolean;
}

interface WishlistStoreValue extends WishlistSnapshot {
  count: number;
  has: (sku: string) => boolean;
  toggle: (sku: string) => void;
  remove: (sku: string) => void;
  clear: () => void;
}

const GUEST_STORAGE_KEY = "toyverse-wishlist:guest";
const USER_STORAGE_PREFIX = "toyverse-wishlist:user:";
const listeners = new Set<() => void>();
const emptySkus: string[] = Object.freeze([]) as unknown as string[];
const serverSnapshot: WishlistSnapshot = Object.freeze({ skus: emptySkus, ready: false });
let activeStorageKey = GUEST_STORAGE_KEY;
let snapshot: WishlistSnapshot = serverSnapshot;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function normalizeSkus(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const sku = entry.trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(sku) || seen.has(sku)) continue;
    seen.add(sku);
    result.push(sku);
  }
  return result;
}

function readStorage(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return normalizeSkus(raw ? JSON.parse(raw) : []);
  } catch {
    try { localStorage.removeItem(key); } catch {}
    return [];
  }
}

function writeStorage(key: string, skus: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(skus));
  } catch {}
}

function emit(next: string[]) {
  snapshot = { skus: normalizeSkus(next), ready: true };
  writeStorage(activeStorageKey, snapshot.skus);
  listeners.forEach((listener) => listener());
}

function initializeLocal() {
  if (snapshot.ready) return;
  snapshot = { skus: readStorage(activeStorageKey), ready: true };
  listeners.forEach((listener) => listener());
}

function switchToCustomerScope(userId: string) {
  const userKey = `${USER_STORAGE_PREFIX}${userId}`;
  const guestSkus = readStorage(GUEST_STORAGE_KEY);
  const userSkus = readStorage(userKey);
  const merged = normalizeSkus([...userSkus, ...guestSkus]);
  activeStorageKey = userKey;
  if (guestSkus.length > 0) {
    try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch {}
  }
  emit(merged);
}

const wishlistActions = {
  has(sku: string) {
    return snapshot.skus.includes(sku);
  },
  toggle(sku: string) {
    const exists = snapshot.skus.includes(sku);
    emit(exists ? snapshot.skus.filter((item) => item !== sku) : [sku, ...snapshot.skus]);
  },
  remove(sku: string) {
    emit(snapshot.skus.filter((item) => item !== sku));
  },
  clear() {
    emit([]);
  },
};

export function WishlistProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initializeLocal();

    const syncFromAnotherTab = (event: StorageEvent) => {
      if (event.key === "toyverse-cart:active-user") {
        const nextUserId = event.newValue?.trim();
        activeStorageKey = nextUserId ? `${USER_STORAGE_PREFIX}${nextUserId}` : GUEST_STORAGE_KEY;
        snapshot = { skus: readStorage(activeStorageKey), ready: true };
        listeners.forEach((listener) => listener());
        return;
      }
      if (event.key !== activeStorageKey) return;
      try {
        snapshot = { skus: normalizeSkus(event.newValue ? JSON.parse(event.newValue) : []), ready: true };
      } catch {
        snapshot = { skus: emptySkus, ready: true };
      }
      listeners.forEach((listener) => listener());
    };
    window.addEventListener("storage", syncFromAnotherTab);

    let active = true;
    void fetchCustomerSession().then(({ status, user }) => {
      if (!active) return;
      if (status === 401) {
        activeStorageKey = GUEST_STORAGE_KEY;
        snapshot = { skus: readStorage(GUEST_STORAGE_KEY), ready: true };
        listeners.forEach((listener) => listener());
        return;
      }
      if (user?.id && user.id.trim()) {
        switchToCustomerScope(user.id.trim());
      }
    });

    return () => {
      active = false;
      window.removeEventListener("storage", syncFromAnotherTab);
    };
  }, []);

  return children;
}

export function useWishlist(): WishlistStoreValue {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return {
    ...state,
    count: state.skus.length,
    ...wishlistActions,
  };
}

export function WishlistButton({
  sku,
  productName,
  className = "product-card__wishlist",
}: {
  sku: string;
  productName: string;
  className?: string;
}) {
  const { skus, ready, toggle } = useWishlist();
  const active = ready && skus.includes(sku);

  return (
    <button
      type="button"
      className={active ? `${className} is-active` : className}
      aria-label={active ? `Bỏ yêu thích ${productName}` : `Thêm ${productName} vào yêu thích`}
      aria-pressed={active}
      title={active ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(sku);
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.2 4.5c2.1 0 3.7 1.1 4.8 2.6 1.1-1.5 2.7-2.6 4.8-2.6 3.6 0 5.4 3.5 3.8 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
      </svg>
    </button>
  );
}
