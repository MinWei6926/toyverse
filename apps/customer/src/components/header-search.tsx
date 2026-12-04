"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function HeaderSearch() {
  const router = useRouter();
  const [value, setValue] = useState("");
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : "/products");
  }
  return (
    <form className="header-search" onSubmit={search}>
      <span aria-hidden="true">⌕</span>
      <input
        aria-label="Tìm món đồ chơi"
        placeholder="Tìm món đồ chơi…"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </form>
  );
}
