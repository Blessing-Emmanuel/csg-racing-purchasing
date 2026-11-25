"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { confirmProof, decideReturn, markOrdered, addProof, requestReturn, setExpectedArrival } from "./delivery-actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { formatDate, formatPence, formatShortDateTime, penceToInput } from "@/lib/format";
import type { FormState } from "@/lib/form";

export type ProofRow = {
  id: string;
  file_name: string;
  url: string | null;
  uploaded_by: string;
  uploader: string;
  uploaded_at: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
};
export type ReturnRow = {
  id: string;
  reason: string;
  file_name: string;
  url: string | null;
  requested_by: string;
  decision: string | null;
  refund_pence: number | null;
  created_at: string;
};

type Props = {
  request: { id: string; status: string; expected_arrival: string | null; requester_id: string; total_pence: number };
  me: { id: string; isSupervisor: boolean; isTeamPrincipal: boolean };
  requesterIsTp: boolean;
  readOnly: boolean;
  proofs: ProofRow[];
  returns: ReturnRow[];
};

/** Uploads a file from the browser to a private bucket, under the request's folder. */
async function uploadFile(bucket: string, requestId: string, file: File): Promise<string | null> {
  const supabase = createBrowserSupabase();
  const path = `${requestId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  return error ? null : path;
}

/** Ordering, expected arrival, proof of delivery and returns for one request. */
export function DeliveryPanel({ request, me, requesterIsTp, readOnly, proofs, returns }: Props) {
  const s = request.status;
  const isRequester = request.requester_id === me.id;
  const open = !["delivered", "rejected", "cancelled", "returned"].includes(s);
  const pendingReturn = returns.find((x) => !x.decision);
  const canDecideReturn = !!pendingReturn && !isRequester && (requesterIsTp ? me.isSupervisor : me.isTeamPrincipal);

  return (
    <>
      {!readOnly && s === "approved" && me.isSupervisor && <OrderForm requestId={request.id} />}

      {!readOnly && open && s !== "draft" && s !== "approved" && (
        <ArrivalForm requestId={request.id} current={request.expected_arrival} />
      )}

      {(s === "ordered" || proofs.length > 0) && (
        <ProofSection requestId={request.id} meId={me.id} canUpload={!readOnly && s === "ordered"} proofs={proofs} />
      )}

      {!readOnly && canDecideReturn && pendingReturn && (
        <DecideReturn requestId={request.id} ret={pendingReturn} total={request.total_pence} />
      )}

      {returns.length > 0 && <ReturnHistory returns={returns} />}

      {!readOnly && isRequester && (s === "ordered" || s === "delivered") && <ReturnForm requestId={request.id} />}

      {["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved"].includes(s) && !(s === "approved" && me.isSupervisor) && (
        <section className="card sec" aria-labelledby="later-h" style={{ background: "var(--bg)" }}>
          <h2 id="later-h">After it&apos;s ordered</h2>
          <button type="button" className="btn" disabled>
            Upload proof of delivery
          </button>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
            A photo of the delivered item. Someone other than the uploader confirms it before it&apos;s marked delivered.
          </p>
          <button type="button" className="btn" disabled>
            Request a return
          </button>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
            Needs a reason and proof (return label or confirmation). The Team Principal approves. The request is marked Returned, not deleted.
          </p>
        </section>
      )}
    </>
  );
}

function OrderForm({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(markOrdered, undefined);
  return (
    <section className="card sec" aria-labelledby="ord-h" style={{ border: "2px solid var(--primary)" }}>
      <h2 id="ord-h">Place the order</h2>
      <p className="muted" style={{ fontSize: 14 }}>
        Both approvals are done. Once you&apos;ve ordered it on the team card, mark it ordered.
      </p>
      <FormMessage state={state} />
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="request_id" value={requestId} />
        <div>
          <label className="lbl" htmlFor="ord-eta">
            Expected arrival <span className="req">*</span>
          </label>
          <input id="ord-eta" name="expected_arrival" type="date" className="inp" required />
        </div>
        <div>
          <label className="lbl" htmlFor="ord-ref">
            Order reference <span className="opt">(optional)</span>
          </label>
          <input id="ord-ref" name="order_reference" className="inp" />
        </div>
        <SubmitButton>Mark ordered</SubmitButton>
      </form>
    </section>
  );
}

function ArrivalForm({ requestId, current }: { requestId: string; current: string | null }) {
  const [state, action] = useActionState(setExpectedArrival, undefined);
  return (
    <section className="card sec" aria-labelledby="eta-h">
      <h2 id="eta-h">Expected arrival</h2>
      <p>{current ? formatDate(current) : <span className="muted">Not set yet</span>}</p>
      <FormMessage state={state} />
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="request_id" value={requestId} />
        <div style={{ flex: "1 1 160px" }}>
          <label className="lbl" htmlFor="eta-new">
            Change it
          </label>
          <input id="eta-new" name="expected_arrival" type="date" className="inp" defaultValue={current ?? ""} />
        </div>
        <SubmitButton className="btn">Update</SubmitButton>
      </form>
      <p className="muted" style={{ fontSize: 13 }}>
        Anyone can update this. Every change is logged.
      </p>
    </section>
  );
}

function ProofSection({ requestId, meId, canUpload, proofs }: { requestId: string; meId: string; canUpload: boolean; proofs: ProofRow[] }) {
  const [state, setState] = useState<FormState>(undefined);
  const [busy, startTransition] = useTransition();
  const [confirmState, confirmAction] = useActionState(confirmProof, undefined);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    startTransition(async () => {
      const path = await uploadFile("proofs", requestId, file);
      if (!path) {
        setState({ error: "Couldn't upload that. Use a photo (JPG, PNG, WebP or HEIC) under 10 MB." });
        return;
      }
      setState(await addProof(requestId, path, file.name));
    });
  };

  return (
    <section className="card sec" aria-labelledby="proof-h" style={canUpload ? { border: "2px solid var(--primary)" } : undefined}>
      <h2 id="proof-h">Proof of delivery</h2>
      <FormMessage state={state} />
      <FormMessage state={confirmState} />
      {proofs.map((p) => (
        <div key={p.id} className="note flex flex-col gap-1.5">
          {p.url ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL to a private photo */}
              <img src={p.url} alt={`Delivery photo: ${p.file_name}`} style={{ width: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 6 }} />
            </a>
          ) : (
            <span>{p.file_name}</span>
          )}
          <span className="muted">
            Uploaded by {p.uploader} · {formatShortDateTime(p.uploaded_at)}
          </span>
          {p.confirmed_at ? (
            <span className="pill s-delivered self-start">Confirmed by {p.confirmed_by}</span>
          ) : p.uploaded_by === meId ? (
            <span className="muted">Waiting for someone else to confirm it.</span>
          ) : canUpload ? (
            <form action={confirmAction}>
              <input type="hidden" name="proof_id" value={p.id} />
              <input type="hidden" name="request_id" value={requestId} />
              <SubmitButton className="btn btn-good w-full">Confirm this photo</SubmitButton>
            </form>
          ) : null}
        </div>
      ))}
      {canUpload && (
        <>
          <label className="btn">
            {busy ? "Uploading…" : "Upload proof of delivery"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/heic"
              capture="environment"
              className="sr-only-label"
              disabled={busy}
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
            A photo of the delivered item. Someone other than the uploader confirms it before it&apos;s marked delivered.
          </p>
        </>
      )}
    </section>
  );
}

function ReturnForm({ requestId }: { requestId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<FormState>(undefined);
  const [busy, startTransition] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const reason = String(form.get("reason") ?? "").trim();
    const file = form.get("proof");
    if (!reason) return setState({ error: "Say why it's going back." });
    if (!(file instanceof File) || file.size === 0) return setState({ error: "Add proof of the return (a return label or confirmation)." });
    startTransition(async () => {
      const path = await uploadFile("returns", requestId, file);
      if (!path) return setState({ error: "Couldn't upload that. Use a PDF or an image under 10 MB." });
      const result = await requestReturn(requestId, reason, path, file.name);
      setState(result);
      if (!result?.error) dialog.current?.close();
    });
  };

  return (
    <section className="card sec" aria-labelledby="ret-h">
      <h2 id="ret-h">Something wrong?</h2>
      <FormMessage state={state} />
      <button type="button" className="btn" onClick={() => dialog.current?.showModal()}>
        Request a return
      </button>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
        Needs a reason and proof (return label or confirmation). The Team Principal approves. The request is marked Returned, not deleted.
      </p>
      <dialog ref={dialog} className="modal" aria-labelledby="ret-dlg-h">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <h2 id="ret-dlg-h" className="section-title">
            Request a return
          </h2>
          <FormMessage state={state} />
          <div>
            <label className="lbl" htmlFor="ret-reason">
              Why is it going back? <span className="req">*</span>
            </label>
            <textarea id="ret-reason" name="reason" className="inp" required />
          </div>
          <div>
            <label className="lbl" htmlFor="ret-proof">
              Proof <span className="req">*</span>
            </label>
            <input id="ret-proof" name="proof" type="file" accept="application/pdf,image/png,image/jpeg,image/webp,image/heic" required />
            <p className="hint">A return label or the supplier&apos;s confirmation.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Sending…" : "Request return"}
            </button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function DecideReturn({ requestId, ret, total }: { requestId: string; ret: ReturnRow; total: number }) {
  const [state, action] = useActionState(decideReturn, undefined);
  return (
    <section className="card sec" aria-labelledby="dec-h" style={{ border: "2px solid var(--primary)" }}>
      <h2 id="dec-h">Return request</h2>
      <p>
        <strong>{ret.requested_by}</strong> asked to return this: {ret.reason}
      </p>
      {ret.url && (
        <a className="file self-start" href={ret.url} target="_blank" rel="noopener noreferrer">
          {ret.file_name}
        </a>
      )}
      <FormMessage state={state} />
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="return_id" value={ret.id} />
        <input type="hidden" name="request_id" value={requestId} />
        <div>
          <label className="lbl" htmlFor="refund">
            Refund amount
          </label>
          <input id="refund" name="refund" className="inp" inputMode="decimal" defaultValue={penceToInput(total)} />
          <p className="hint">Up to {formatPence(total)}. It&apos;s taken off the spent total.</p>
        </div>
        <div>
          <label className="lbl" htmlFor="dec-c">
            Comment <span className="opt">(optional)</span>
          </label>
          <textarea id="dec-c" name="comment" className="inp" style={{ minHeight: 64 }} />
        </div>
        <SubmitButton name="decision" value="approve" className="btn btn-good">
          Approve return
        </SubmitButton>
        <SubmitButton name="decision" value="decline" className="btn btn-danger">
          Decline
        </SubmitButton>
      </form>
    </section>
  );
}

function ReturnHistory({ returns }: { returns: ReturnRow[] }) {
  return (
    <section className="card sec" aria-labelledby="rh-h">
      <h2 id="rh-h">Returns</h2>
      {returns.map((x) => (
        <div key={x.id} className="note flex flex-col gap-1">
          <span>
            {x.requested_by}: {x.reason}
          </span>
          {x.url && (
            <a href={x.url} target="_blank" rel="noopener noreferrer">
              {x.file_name}
            </a>
          )}
          <span className="muted">
            {x.decision === "approved"
              ? `Approved · refund ${formatPence(x.refund_pence)}`
              : x.decision === "declined"
                ? "Declined"
                : "Waiting for a decision"}
          </span>
        </div>
      ))}
    </section>
  );
}
