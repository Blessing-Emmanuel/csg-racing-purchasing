"use client";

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

/** Ordering, proof of delivery and returns. */
export function DeliveryPanel(props: {
  request: { id: string; status: string; expected_arrival: string | null; requester_id: string; total_pence: number };
  me: { id: string; isSupervisor: boolean; isTeamPrincipal: boolean };
  requesterIsTp: boolean;
  readOnly: boolean;
  proofs: ProofRow[];
  returns: ReturnRow[];
}) {
  void props; // filled in by the ordering and delivery stage
  return (
    <section className="card sec" aria-labelledby="later-h" style={{ background: "var(--bg)" }}>
      <h2 id="later-h">After it&apos;s ordered</h2>
      <button type="button" className="btn" disabled>
        Upload proof of delivery
      </button>
      <p className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
        A photo of the delivered item. Someone other than the uploader confirms it before it&apos;s marked delivered.
      </p>
      <button type="button" className="btn" disabled>
        Request a return
      </button>
    </section>
  );
}
