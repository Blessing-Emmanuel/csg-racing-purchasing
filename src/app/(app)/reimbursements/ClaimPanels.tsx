"use client";

import { useActionState, useState, useTransition } from "react";
import { addReceipt, payClaim, reviewClaim } from "./actions";
import { uploadReceipt } from "./ClaimForm";
import { FormMessage, SubmitButton } from "@/components/forms";
import { londonToday } from "@/lib/format";
import type { FormState } from "@/lib/form";

/** Approve / request changes / reject, for the Team Principal or the supervisor. */
export function ClaimReview({ claimId, stageLabel }: { claimId: string; stageLabel: string }) {
  const [state, action] = useActionState(reviewClaim, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="muted" style={{ fontSize: 14 }}>
        Waiting for your review ({stageLabel}).
      </p>
      <FormMessage state={state} />
      <input type="hidden" name="claim_id" value={claimId} />
      <div>
        <label className="lbl" htmlFor="cr-c">
          Comment <span style={{ fontWeight: 400, color: "var(--muted)" }}>(needed for changes or rejection)</span>
        </label>
        <textarea id="cr-c" name="comment" className="inp" />
      </div>
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="decision" value="approve" className="btn btn-good">
          Approve
        </SubmitButton>
        <SubmitButton name="decision" value="changes" className="btn btn-warn">
          Request changes
        </SubmitButton>
        <SubmitButton name="decision" value="reject" className="btn btn-danger">
          Reject
        </SubmitButton>
      </div>
    </form>
  );
}

/** The supervisor marks an approved claim paid. */
export function ClaimPay({ claimId }: { claimId: string }) {
  const [state, action] = useActionState(payClaim, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <FormMessage state={state} />
      <input type="hidden" name="claim_id" value={claimId} />
      <div>
        <label className="lbl" htmlFor="paid-on">
          Date paid
        </label>
        <input id="paid-on" name="paid_on" type="date" className="inp" defaultValue={londonToday()} required />
      </div>
      <SubmitButton>Mark paid</SubmitButton>
    </form>
  );
}

/** The claimant adds the receipt once an "about to buy" claim has been bought. */
export function ClaimReceipt({ claimId, plannedDate }: { claimId: string; plannedDate: string | null }) {
  const [state, setState] = useState<FormState>(undefined);
  const [busy, startTransition] = useTransition();
  const [boughtOn, setBoughtOn] = useState(plannedDate ?? londonToday());
  return (
    <div className="flex flex-col gap-2">
      <FormMessage state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="lbl" htmlFor="rc-date">
            Date bought
          </label>
          <input id="rc-date" type="date" className="inp" value={boughtOn} onChange={(e) => setBoughtOn(e.target.value)} />
        </div>
        <label className="btn btn-primary">
          {busy ? "Uploading…" : "Add receipt"}
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp,image/heic"
            className="sr-only-label"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              startTransition(async () => {
                const path = await uploadReceipt(file);
                if (!path) return setState({ error: "Couldn't upload the receipt. Use a PDF or a photo under 10 MB." });
                setState(await addReceipt(claimId, path, file.name, boughtOn));
              });
            }}
          />
        </label>
      </div>
    </div>
  );
}
