"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { createRequestFromToBuy, deleteToBuyItems } from "./actions";
import { FormMessage } from "@/components/forms";
import type { FormState } from "@/lib/form";

export type ToBuyRow = {
  id: string;
  name: string;
  quantity: number | null;
  department: string;
  addedByName: string;
  addedByRole: string;
  tags: string[];
  orderBy: string | null;
  orderByClass: string;
  added: string;
  draft: { id: string; ref: string | null } | null;
};

/** The list, with checkboxes for bulk delete and "Create request from selected". */
export function ToBuyTable({ rows, readOnly, canDeleteAny }: { rows: ToBuyRow[]; readOnly: boolean; canDeleteAny: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, setState] = useState<FormState>(undefined);
  const [pending, startTransition] = useTransition();

  // Items already in a draft can't go into another request.
  const selectable = rows.filter((r) => !r.draft);
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const run = (fn: (ids: string[]) => Promise<FormState>) =>
    startTransition(async () => {
      const result = await fn([...selected]);
      setState(result);
      if (!result?.error) setSelected(new Set());
    });

  return (
    <>
      <FormMessage state={state} />
      {!readOnly && selected.size > 0 && (
        <div
          role="toolbar"
          aria-label="Selected items"
          className="flex flex-wrap items-center gap-3"
          style={{ padding: "10px 16px", borderRadius: 10, background: "var(--nav-on)" }}
        >
          <span style={{ fontWeight: 600, color: "var(--progress-fg)" }}>{selected.size} selected</span>
          <button type="button" className="btn btn-primary btn-small" disabled={pending} onClick={() => run(createRequestFromToBuy)}>
            Create request from selected
          </button>
          <button
            type="button"
            className="btn btn-danger btn-small"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`Delete ${selected.size} item${selected.size === 1 ? "" : "s"} from the to-buy wishlist?`)) run(deleteToBuyItems);
            }}
          >
            Delete
          </button>
          <span className="muted" style={{ fontSize: 14 }}>
            {canDeleteAny
              ? "You can delete any item."
              : "You can delete items you added. The Team Principal and the admin can delete any item."}
          </span>
        </div>
      )}

      <div className="card tblwrap">
        <table className="tbl">
          <thead>
            <tr>
              {!readOnly && (
                <th style={{ width: 40 }}>
                  <label className="sr-only-label" htmlFor="sel-all">Select all</label>
                  <input
                    id="sel-all"
                    type="checkbox"
                    className="chk"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((r) => r.id)))}
                  />
                </th>
              )}
              <th>Item</th>
              <th>Department</th>
              <th>Added by</th>
              <th>Details filled in</th>
              <th>Order by</th>
              <th>Added</th>
              {!readOnly && (
                <th>
                  <span className="sr-only-label">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="muted">
                  Nothing on the list.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className={selected.has(r.id) ? "sel" : undefined}>
                {!readOnly && (
                  <td>
                    <label className="sr-only-label" htmlFor={`r-${r.id}`}>
                      Select {r.name}
                    </label>
                    <input
                      id={`r-${r.id}`}
                      type="checkbox"
                      className="chk"
                      checked={selected.has(r.id)}
                      disabled={!!r.draft}
                      onChange={() => toggle(r.id)}
                    />
                  </td>
                )}
                <td style={{ fontWeight: 600 }}>
                  {r.name}
                  {r.quantity && r.quantity > 1 ? ` ×${r.quantity}` : ""}
                  {r.draft && (
                    <div className="sub">
                      In a draft request · <Link href={`/requests/${r.draft.id}`}>open it</Link>
                    </div>
                  )}
                </td>
                <td>{r.department}</td>
                <td>
                  {r.addedByName}
                  <div className="sub">{r.addedByRole}</div>
                </td>
                <td>
                  {r.tags.length ? (
                    <span className="flex flex-wrap gap-1">
                      {r.tags.map((t) => (
                        <span key={t} className="tag">
                          {t}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="muted">Name only</span>
                  )}
                </td>
                <td>{r.orderBy ? <span className={r.orderByClass}>{r.orderBy}</span> : <span className="muted">—</span>}</td>
                <td className="muted">{r.added}</td>
                {!readOnly && (
                  <td>
                    {!r.draft && (
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            setState(await createRequestFromToBuy([r.id]));
                          })
                        }
                      >
                        Create request
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
