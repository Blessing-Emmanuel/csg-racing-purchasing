"use client";

import { useActionState, useRef } from "react";
import { acknowledge, logSponsorMoney } from "./actions";
import { FormMessage, SubmitButton } from "@/components/forms";

/** "Log sponsor money" button and its dialog. */
export function LogMoneyButton({ sponsors }: { sponsors: { id: string; name: string }[] }) {
  const [state, action] = useActionState(logSponsorMoney, undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="btn" onClick={() => dialog.current?.showModal()}>
        Log sponsor money
      </button>
      <dialog ref={dialog} className="modal" aria-labelledby="lm-h">
        <form action={action} className="flex flex-col gap-4">
          <h2 id="lm-h" className="section-title">
            Log sponsor money
          </h2>
          <FormMessage state={state} />
          {sponsors.length === 0 ? (
            <p className="muted">No suppliers are marked as sponsors yet. The admin marks them under Admin → Suppliers.</p>
          ) : (
            <>
              <div>
                <label className="lbl" htmlFor="lm-s">
                  Sponsor
                </label>
                <select id="lm-s" name="supplier_id" className="inp" required>
                  {sponsors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="lbl" htmlFor="lm-a">
                  Amount
                </label>
                <input id="lm-a" name="amount" className="inp" inputMode="decimal" placeholder="£" required />
                <p className="hint">Money or credit that can only be spent with this sponsor. It counts towards the season&apos;s budget.</p>
              </div>
              <div>
                <label className="lbl" htmlFor="lm-n">
                  Notes <span className="opt">(optional)</span>
                </label>
                <input id="lm-n" name="notes" className="inp" />
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {sponsors.length > 0 && <SubmitButton>Log it</SubmitButton>}
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** The finance flag holder's Acknowledge button. */
export function AcknowledgeButton({ kind, id }: { kind: "funds" | "item"; id: string }) {
  const [state, action] = useActionState(acknowledge, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {state?.error && <p className="error-text">{state.error}</p>}
      <SubmitButton className="btn btn-primary btn-small">Acknowledge</SubmitButton>
    </form>
  );
}
