"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Put this inside a `<form method="get">` filter. Changing a dropdown or
 * checkbox applies the filter straight away, without a Filter button, and
 * the page keeps its scroll position. Typing in a text box still waits for
 * Enter (or the form's own button), so the page doesn't reload on every key.
 */
export function AutoSubmit() {
  const marker = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const form = marker.current?.closest("form");
    if (!form) return;

    // Builds the URL from the form, leaving out empty filters.
    const apply = () => {
      const params = new URLSearchParams();
      for (const [name, value] of new FormData(form)) {
        if (typeof value === "string" && value !== "") params.append(name, value);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    };
    const onChange = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (el.tagName === "SELECT" || el.type === "checkbox") apply();
    };
    const onSubmit = (e: Event) => {
      e.preventDefault();
      apply();
    };

    form.addEventListener("change", onChange);
    form.addEventListener("submit", onSubmit);
    return () => {
      form.removeEventListener("change", onChange);
      form.removeEventListener("submit", onSubmit);
    };
  }, [router, pathname]);

  return <span ref={marker} hidden />;
}
