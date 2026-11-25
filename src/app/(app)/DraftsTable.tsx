"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteDrafts } from "./requests/actions";
import { FormMessage } from "@/components/forms";
import type { FormState } from "@/lib/form";

type Draft = { id: string; title: string; department: string; total: string; updated: string };

/** The signed-in person's drafts, with delete one or many. */
export function DraftsTable({ drafts, readOnly }: { drafts: Draft[]; readOnly: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, setState] = useState<FormState>(undefined);
  const [pending, startTransition] = useTransition();
  const all = drafts.length > 0 && drafts.every((d) => selected.has(d.id));

  const remove = () => {
    if (!window.confirm(`Delete ${selected.size} draft${selected.size === 1 ? "" : "s"}? This can't be undone.`)) return;
    startTransition(async () => {
      setState(await deleteDrafts([...selected]));
      setSelected(new Set());
    });
  };

  return (
    <>
      <FormMessage state={state} />
      {!readOnly && selected.size > 0 && (
        <div role="toolbar" aria-label="Selected drafts" className="flex flex-wrap items-center gap-3" style={{ padding: "10px 16px", borderRadius: 10, background: "var(--nav-on)" }}>
          <span style={{ fontWeight: 600, color: "var(--progress-fg)" }}>{selected.size} selected</span>
          <button type="button" className="btn btn-danger btn-small" disabled={pending} onClick={remove}>
            Delete
          </button>
          <span className="muted" style={{ fontSize: 14 }}>
            Only drafts can be deleted. Submitted requests are cancelled instead.
          </span>
        </div>
      )}
      <div className="card tblwrap">
        <table className="tbl">
          <thead>
            <tr>
              {!readOnly && (
                <th style={{ width: 40 }}>
                  <label className="sr-only-label" htmlFor="d-all">
                    Select all drafts
                  </label>
                  <input id="d-all" type="checkbox" className="chk" checked={all} onChange={() => setSelected(all ? new Set() : new Set(drafts.map((d) => d.id)))} />
                </th>
              )}
              <th>Draft</th>
              <th>Department</th>
              <th className="num">Total</th>
              <th>Last saved</th>
            </tr>
          </thead>
          <tbody>
            {drafts.map((d) => (
              <tr key={d.id} className={selected.has(d.id) ? "sel" : undefined}>
                {!readOnly && (
                  <td>
                    <label className="sr-only-label" htmlFor={`d-${d.id}`}>
                      Select {d.title}
                    </label>
                    <input
                      id={`d-${d.id}`}
                      type="checkbox"
                      className="chk"
                      checked={selected.has(d.id)}
                      onChange={() => {
                        const next = new Set(selected);
                        if (next.has(d.id)) next.delete(d.id);
                        else next.add(d.id);
                        setSelected(next);
                      }}
                    />
                  </td>
                )}
                <td>
                  <Link className="rowlink" href={`/requests/${d.id}/edit`}>
                    {d.title}
                  </Link>
                </td>
                <td>{d.department || <span className="muted">—</span>}</td>
                <td className="num">{d.total}</td>
                <td className="muted">{d.updated}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
