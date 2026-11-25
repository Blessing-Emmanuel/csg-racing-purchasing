"use client";

import { useActionState, useRef } from "react";
import { acknowledge, addSponsor, logSponsorMoney } from "./actions";
import { FormMessage, SubmitButton } from "@/components/forms";

/** "Add new sponsor" button and its dialog. */
export function AddSponsorButton() {
  const [state, action] = useActionState(addSponsor, undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="btn btn-hover-blue" onClick={() => dialog.current?.showModal()}>
        {/* The same plus as the sidebar's New request button. */}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        Add new sponsor
      </button>
      <dialog ref={dialog} className="modal" aria-labelledby="as-h">
        <form action={action} className="flex flex-col gap-4">
          <h2 id="as-h" className="section-title">
            Add new sponsor
          </h2>
          <FormMessage state={state} />
          <div>
            <label className="lbl" htmlFor="as-n">
              Sponsor name
            </label>
            <input id="as-n" name="name" className="inp" required autoComplete="off" />
          </div>
          <div className="flex flex-wrap gap-2">
            <SubmitButton>Add sponsor</SubmitButton>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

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
            <p className="muted">No sponsors yet. Add one with Add new sponsor</p>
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
              <fieldset>
                <legend className="lbl">Type</legend>
                <label className="radio">
                  <input type="radio" name="kind" value="credit" defaultChecked /> Store credit
                </label>
                <label className="radio">
                  <input type="radio" name="kind" value="cash" /> Cash
                </label>
                <p className="hint">Store credit can only be spent with this sponsor, but cash can be spent on anything</p>
              </fieldset>
              <div>
                <label className="lbl" htmlFor="lm-a">
                  Amount
                </label>
                <input id="lm-a" name="amount" className="inp" inputMode="decimal" placeholder="£" required />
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
