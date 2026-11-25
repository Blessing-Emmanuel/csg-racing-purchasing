"use client";

import { useState, useTransition } from "react";
import { deleteClaimDraft, saveClaim, type ClaimInput } from "./actions";
import { FormMessage } from "@/components/forms";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import type { FormState } from "@/lib/form";

const RECEIPT_TYPES = "application/pdf,image/png,image/jpeg,image/webp,image/heic";

/** Uploads a receipt to the private receipts bucket and returns its path. */
export async function uploadReceipt(file: File): Promise<string | null> {
  const supabase = createBrowserSupabase();
  const path = `claims/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
  const { error } = await supabase.storage.from("receipts").upload(path, file, { contentType: file.type });
  return error ? null : path;
}

/** New claim, or editing a draft / a claim with changes requested. */
export function ClaimForm({ departments, initial, status }: { departments: { id: string; name: string }[]; initial: ClaimInput; status: string }) {
  const [form, setForm] = useState<ClaimInput>(initial);
  const [state, setState] = useState<FormState>(undefined);
  const [busy, startTransition] = useTransition();
  const set = <K extends keyof ClaimInput>(k: K, v: ClaimInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = (submit: boolean) =>
    startTransition(async () => {
      const result = await saveClaim(form, submit);
      if (result?.id) setForm((f) => ({ ...f, id: result.id! }));
      setState(result);
    });

  const onReceipt = (file: File | undefined) => {
    if (!file) return;
    startTransition(async () => {
      const path = await uploadReceipt(file);
      if (!path) return setState({ error: "Couldn't upload the proof of payment. Use a PDF or a photo under 10 MB." });
      setForm((f) => ({ ...f, receipt_path: path, receipt_name: file.name }));
      setState(undefined);
    });
  };

  const editing = !!form.id;
  return (
    <form className="card flex flex-col gap-4" aria-labelledby="new-h" style={{ padding: 20 }} data-tour="claim-form" onSubmit={(e) => e.preventDefault()}>
      <h2 id="new-h" className="section-title">
        {status === "changes_requested" ? "Fix and resubmit your claim" : editing ? "Your draft claim" : "New claim"}
      </h2>
      <FormMessage state={state} />

      <div className="flex flex-col gap-1.5">
        <span className="lbl" style={{ margin: 0 }} id="when-l">
          Have you bought it yet? <span className="req">*</span>
        </span>
        <div className="seg self-start" role="group" aria-labelledby="when-l">
          <button type="button" aria-pressed={form.already_bought} onClick={() => set("already_bought", true)}>
            Already bought
          </button>
          <button type="button" aria-pressed={!form.already_bought} onClick={() => set("already_bought", false)}>
            About to buy (ask first)
          </button>
        </div>
        {!form.already_bought && (
          <p className="muted" style={{ fontSize: 14 }}>
            Get approval before you spend.
          </p>
        )}
      </div>

      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <div className="span2">
          <label className="lbl" htmlFor="c-item">
            {form.already_bought ? "What did you buy?" : "What are you buying?"} <span className="req">*</span>
          </label>
          <input id="c-item" className="inp" placeholder="e.g. Solder wire and flux" value={form.item} onChange={(e) => set("item", e.target.value)} />
        </div>
        <div>
          <label className="lbl" htmlFor="c-dept">
            Department <span className="req">*</span>
          </label>
          <select id="c-dept" className="inp" value={form.department_id} onChange={(e) => set("department_id", e.target.value)}>
            <option value="">Choose…</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="lbl" htmlFor="c-where">
            Where from <span className="req">*</span>
          </label>
          <input id="c-where" className="inp" placeholder="Shop or website" value={form.where_bought} onChange={(e) => set("where_bought", e.target.value)} />
        </div>
        <div>
          <label className="lbl" htmlFor="c-price">
            Price <span className="req">*</span>
          </label>
          <input id="c-price" className="inp" inputMode="decimal" placeholder="£" value={form.price} onChange={(e) => set("price", e.target.value)} />
          <div className="seg" role="group" aria-label="VAT" style={{ marginTop: 8 }}>
            <button type="button" aria-pressed={form.price_includes_vat} onClick={() => set("price_includes_vat", true)}>
              Inc VAT
            </button>
            <button type="button" aria-pressed={!form.price_includes_vat} onClick={() => set("price_includes_vat", false)}>
              Ex VAT
            </button>
          </div>
        </div>
        <div>
          <label className="lbl" htmlFor="c-date">
            {form.already_bought ? "Date bought" : "Planned date"} <span className="req">*</span>
          </label>
          <input id="c-date" type="date" className="inp" value={form.bought_on} onChange={(e) => set("bought_on", e.target.value)} />
        </div>
        <div className="span2">
          <label className="lbl" htmlFor="c-why">
            Why was this needed, and why not through a normal request? <span className="req">*</span>
          </label>
          <textarea id="c-why" className="inp" value={form.reason} onChange={(e) => set("reason", e.target.value)} />
        </div>
        <fieldset className="span2 flex flex-col gap-3">
          <legend className="lbl">
            Bank details to pay you back <span className="req">*</span>
          </legend>
          <p className="hint" style={{ marginTop: 0 }}>
            Must be the account for the card you paid with. Only you and the Supervisor can see these
          </p>
          <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <div>
              <label className="lbl" htmlFor="c-an">
                Name on the account
              </label>
              <input id="c-an" className="inp" autoComplete="off" value={form.account_name} onChange={(e) => set("account_name", e.target.value)} />
            </div>
            <div>
              <label className="lbl" htmlFor="c-bank">
                Bank
              </label>
              <input id="c-bank" className="inp" autoComplete="off" value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} />
            </div>
            <div>
              <label className="lbl" htmlFor="c-sc">
                Sort code
              </label>
              <input id="c-sc" className="inp" inputMode="numeric" autoComplete="off" placeholder="12-34-56" value={form.sort_code} onChange={(e) => set("sort_code", e.target.value)} />
            </div>
            <div>
              <label className="lbl" htmlFor="c-acc">
                Account number
              </label>
              <input id="c-acc" className="inp" inputMode="numeric" autoComplete="off" placeholder="8 digits" value={form.account_number} onChange={(e) => set("account_number", e.target.value)} />
            </div>
          </div>
        </fieldset>
        <div className="span2">
          <label className="lbl" htmlFor="c-notes">
            Extra notes <span className="opt">(optional)</span>
          </label>
          <textarea id="c-notes" className="inp" style={{ minHeight: 64 }} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
      </div>

      <div>
        <span className="lbl">
          Proof of payment {form.already_bought && <span className="req">*</span>}{" "}
          <span className="opt">(showing your full name and the last 4 digits of your card number)</span>
        </span>
        <div className="drop" style={{ flexDirection: "row", flexWrap: "wrap", textAlign: "left", padding: 16 }}>
          <label className="btn">
            {busy ? "Working…" : form.receipt_name ? "Replace proof of payment" : "Upload proof of payment"}
            <input type="file" accept={RECEIPT_TYPES} className="sr-only-label" disabled={busy} onChange={(e) => onReceipt(e.target.files?.[0])} />
          </label>
          <span className="muted" style={{ fontSize: 14 }}>
            {form.receipt_name ?? (form.already_bought ? "Photo or PDF, e.g. a receipt or bank statement" : "Add it once you've bought it")}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => save(true)}>
          {status === "changes_requested" ? "Resubmit claim" : "Submit claim"}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>
          Save draft
        </button>
        {form.id && status === "draft" && (
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Delete this draft claim?"))
                startTransition(async () => {
                  const r = await deleteClaimDraft(form.id!);
                  if (r?.error) setState(r);
                });
            }}
          >
            Delete draft
          </button>
        )}
      </div>
    </form>
  );
}
