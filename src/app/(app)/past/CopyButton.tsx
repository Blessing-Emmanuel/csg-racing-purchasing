"use client";

import { useState, useTransition } from "react";
import { copyToToBuy } from "./actions";

/** "Copy to to-buy wishlist" on a past request (or a fully sponsored item). */
export function CopyButton({ kind, id }: { kind: "request" | "sponsored"; id: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (message) {
    return (
      <span role="status" className="muted" style={{ fontSize: 14 }}>
        {message}
      </span>
    );
  }
  return (
    <button
      type="button"
      className="btn btn-small"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await copyToToBuy(kind, id);
          setMessage(result?.error ?? result?.message ?? "Copied.");
        })
      }
    >
      Copy to to-buy wishlist
    </button>
  );
}
