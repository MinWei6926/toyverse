"use client";

import { useEffect, useMemo, useState } from "react";
import type { CheckoutQuoteRequest, CheckoutQuoteResponse } from "@toyverse/contracts";
import type { CartLineInput } from "../components/cart-store";
import { getStoreApiBase } from "./store-api";

interface QuoteState {
  quote: CheckoutQuoteResponse | null;
  loading: boolean;
  error: string | null;
}

export function useCheckoutQuote(items: CartLineInput[]): QuoteState {
  const requestKey = useMemo(() => JSON.stringify(items), [items]);
  const [state, setState] = useState<QuoteState>({ quote: null, loading: false, error: null });

  useEffect(() => {
    if (!items.length) {
      setState({ quote: null, loading: false, error: null });
      return;
    }
    const apiBase = getStoreApiBase();
    if (!apiBase) {
      setState({ quote: null, loading: false, error: "Chưa thể tính tạm tính lúc này. Vui lòng thử lại sau." });
      return;
    }

    const controller = new AbortController();
    const requestItems = JSON.parse(requestKey) as CheckoutQuoteRequest["items"];
    setState((current) => ({ ...current, loading: true, error: null }));
    fetch(`${apiBase}/api/store/checkout/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "include",
      body: JSON.stringify({ items: requestItems }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const contentType = response.headers.get("content-type") ?? "";
        let body: unknown = null;
        if (contentType.includes("application/json")) {
          try { body = await response.json(); } catch { body = null; }
        }
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body && body.error && typeof body.error === "object" && "message" in body.error
            ? String(body.error.message)
            : "Chưa thể tính tạm tính lúc này.";
          throw new Error(message);
        }
        if (!body || typeof body !== "object") throw new Error("Phản hồi tạm tính không hợp lệ.");
        return body as CheckoutQuoteResponse;
      })
      .then((quote) => setState({ quote, loading: false, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ quote: null, loading: false, error: error instanceof Error ? error.message : "Không thể tải tạm tính." });
      });

    return () => controller.abort();
  }, [items.length, requestKey]);

  return state;
}
