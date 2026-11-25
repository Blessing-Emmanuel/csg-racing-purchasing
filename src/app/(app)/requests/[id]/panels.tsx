"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { addComment, cancelRequest, reviewRequest, setUrgent } from "./actions";
import { FormMessage, SubmitButton } from "@/components/forms";

/** "Your review" for the Team Principal or the supervisor when it's their turn. */
export function ReviewPanel({ requestId, stage, splitNote }: { requestId: string; stage: "team_principal" | "supervisor"; splitNote: string | null }) {
  const [state, action] = useActionState(reviewRequest, undefined);
  return (
    <section className="card sec" aria-labelledby="rev-h" style={{ border: "2px solid var(--primary)" }}>
      <h2 id="rev-h">Your review</h2>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
        {stage === "team_principal"
          ? "This needs Team Principal Approval before it goes to the supervisor."
          : "Team Principal Approval is done. You're the last step before ordering."}
      </p>
      {splitNote && (
        <p className="note note-warn" role="note">
          {splitNote}
        </p>
      )}
      <FormMessage state={state} />
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="request_id" value={requestId} />
        <div>
          <label className="lbl" htmlFor="rev">
            Comment <span style={{ fontWeight: 400, color: "var(--muted)" }}>(needed for changes or rejection)</span>
          </label>
          <textarea id="rev" name="comment" className="inp" />
        </div>
        <SubmitButton name="decision" value="approve" className="btn btn-good">
          Approve
        </SubmitButton>
        <SubmitButton name="decision" value="changes" className="btn btn-warn">
          Request changes
        </SubmitButton>
        <SubmitButton name="decision" value="reject" className="btn btn-danger">
          Reject
        </SubmitButton>
      </form>
      <p className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
        {stage === "supervisor"
          ? "Requesting changes sends it back to the requester, then back to you. If they change the items or the total, it needs Team Principal Approval again first. Rejecting ends the request."
          : "Requesting changes sends it back to the requester, then back to you. Rejecting ends the request."}
      </p>
    </section>
  );
}

/** Edit and Cancel, shown only to the requester. */
export function RequesterPanel({ requestId, canEdit, canCancel, ordered }: { requestId: string; canEdit: boolean; canCancel: boolean; ordered: boolean }) {
  const [state, action] = useActionState(cancelRequest, undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <section className="card sec" aria-labelledby="own-h">
      <h2 id="own-h">Requester actions</h2>
      <p className="muted" style={{ fontSize: 12 }}>
        Only you see these.
      </p>
      <FormMessage state={state} />
      {canEdit ? (
        <Link className="btn" href={`/requests/${requestId}/edit`}>
          Edit
        </Link>
      ) : (
        <button type="button" className="btn" disabled>
          Edit
        </button>
      )}
      {canCancel && (
        <button type="button" className="btn btn-danger" onClick={() => dialog.current?.showModal()}>
          Cancel request
        </button>
      )}
      <p className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
        {ordered
          ? "This has been ordered and can't be cancelled. If it needs to go back, request a return."
          : "Cancelling asks whether to put the items back on the to-buy wishlist. Once ordered, there's no cancel button, only a return request."}
      </p>

      <dialog ref={dialog} className="modal" aria-labelledby="cancel-h">
        <form action={action} className="flex flex-col gap-4" onSubmit={() => dialog.current?.close()}>
          <input type="hidden" name="request_id" value={requestId} />
          <h2 id="cancel-h" className="section-title">
            Cancel this request?
          </h2>
          <p>Add these items back to the to-buy wishlist?</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="add_back" value="true" className="btn btn-primary">
              Cancel and add items back
            </button>
            <button type="submit" name="add_back" value="false" className="btn btn-danger">
              Cancel without adding back
            </button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Keep the request
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

/** Team Principal only: mark or unmark urgent. */
export function UrgentToggle({ requestId, urgent }: { requestId: string; urgent: boolean }) {
  const [state, action] = useActionState(setUrgent, undefined);
  return (
    <section className="card sec" aria-labelledby="urg-h">
      <h2 id="urg-h">Urgency</h2>
      <FormMessage state={state} />
      <form action={action}>
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="urgent" value={urgent ? "false" : "true"} />
        <SubmitButton className="btn w-full">{urgent ? "Remove urgent flag" : "Mark urgent"}</SubmitButton>
      </form>
      <p className="muted" style={{ fontSize: 12 }}>
        Only the Team Principal can mark requests urgent. Urgent requests sort near the top.
      </p>
    </section>
  );
}

export function CommentForm({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(addComment, undefined);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      action={async (fd) => {
        await action(fd);
        form.current?.reset();
      }}
    >
      <FormMessage state={state?.error ? state : undefined} />
      <input type="hidden" name="request_id" value={requestId} />
      <label className="lbl" htmlFor="cmt">
        Add a comment
      </label>
      <textarea id="cmt" name="body" className="inp" placeholder="Visible to everyone with access" />
      <div style={{ marginTop: 10 }}>
        <SubmitButton className="btn">Comment</SubmitButton>
      </div>
    </form>
  );
}
