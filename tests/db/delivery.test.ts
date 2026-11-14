/** Ordering, proof of delivery, the overdue cap and returns. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TestDb, U, makeDraft } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

/** A head's request that has both approvals. */
async function approved(userId: string = U.mech) {
  const id = await makeDraft(db, userId);
  await db.as(userId);
  await db.q("select public.submit_request($1)", [id]);
  await db.as(U.tp);
  await db.q("select public.review_request($1, 'approve', '')", [id]);
  await db.as(U.sup);
  await db.q("select public.review_request($1, 'approve', '')", [id]);
  return id;
}

async function ordered(userId: string = U.mech, arrival = "current_date + 7") {
  const id = await approved(userId);
  await db.as(U.sup);
  await db.q(`select public.mark_ordered($1, ${arrival}, 'ORD-1')`, [id]);
  return id;
}

async function addProof(userId: string, requestId: string) {
  await db.as(userId);
  const { add_delivery_proof: proofId } = await db.one<{ add_delivery_proof: string }>(
    "select public.add_delivery_proof($1, $2, 'photo.jpg')",
    [requestId, `${requestId}/photo.jpg`],
  );
  return proofId;
}

async function status(id: string) {
  await db.asSystem();
  return (await db.one<{ status: string }>("select status from public.requests where id = $1", [id])).status;
}

describe("ordering", () => {
  it("only the supervisor marks orders, and needs the expected arrival", async () => {
    const id = await approved();
    for (const other of [U.tp, U.admin, U.mech]) {
      await db.as(other);
      expect(await db.fails("select public.mark_ordered($1, current_date + 7)", [id])).toMatch(/Only the supervisor/);
    }
    await db.as(U.sup);
    expect(await db.fails("select public.mark_ordered($1, null)", [id])).toMatch(/expected arrival/);
    await db.q("select public.mark_ordered($1, current_date + 7, 'ORD-1')", [id]);
    expect(await status(id)).toBe("ordered");
  });

  it("can't order something that isn't approved", async () => {
    const id = await makeDraft(db, U.mech);
    await db.as(U.mech);
    await db.q("select public.submit_request($1)", [id]);
    await db.as(U.sup);
    expect(await db.fails("select public.mark_ordered($1, current_date + 7)", [id])).toMatch(/Only approved/);
  });

  it("anyone can change the expected arrival, and it's audited", async () => {
    const id = await ordered();
    await db.as(U.pt);
    await db.q("select public.set_expected_arrival($1, current_date + 10)", [id]);
    await db.asSystem();
    const rows = await db.q(
      "select actor_id from public.audit_log where record_id = $1 and field = 'expected_arrival' order by id desc limit 1",
      [id],
    );
    expect(rows[0].actor_id).toBe(U.pt);
  });

  it("shows as Awaiting proof once the expected arrival has passed", async () => {
    const id = await ordered(U.mech, "current_date - 1");
    await db.as(U.mech);
    const r = await db.one("select display_status from public.requests_view where id = $1", [id]);
    expect(r.display_status).toBe("awaiting_proof");
  });
});

describe("proof of delivery", () => {
  it("anyone can upload, someone else must confirm, then it's delivered", async () => {
    const id = await ordered();
    const proof = await addProof(U.pt, id);
    await db.as(U.pt);
    expect(await db.fails("select public.confirm_delivery_proof($1)", [proof])).toMatch(/other than the uploader/);
    expect(await status(id)).toBe("ordered");
    await db.as(U.mech);
    await db.q("select public.confirm_delivery_proof($1)", [proof]);
    expect(await status(id)).toBe("delivered");
  });

  it("can't add proof before it's ordered", async () => {
    const id = await approved();
    await db.as(U.mech);
    expect(await db.fails("select public.add_delivery_proof($1, $2, 'x.jpg')", [id, `${id}/x.jpg`])).toMatch(/once it's been ordered/);
  });
});

describe("the overdue cap", () => {
  it("blocks submitting at 3 overdue proofs, but drafts can still be written", async () => {
    for (let i = 0; i < 3; i++) await ordered(U.mech, "current_date - 2");
    const draft = await makeDraft(db, U.mech); // writing a draft still works
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [draft])).toMatch(/3 deliveries overdue for proof/);
    const blocked = await db.q<{ member_id: string; overdue: number }>("select * from public.blocked_members()");
    expect(blocked.find((b) => b.member_id === U.mech)?.overdue).toBe(3);
  });

  it("2 overdue is a warning, not a block", async () => {
    for (let i = 0; i < 2; i++) await ordered(U.mech, "current_date - 2");
    const draft = await makeDraft(db, U.mech);
    await db.as(U.mech);
    expect((await db.one("select public.submit_request($1) as s", [draft])).s).toBe("submitted");
  });

  it("the Team Principal or the admin can override for 7 days; others can't", async () => {
    for (let i = 0; i < 3; i++) await ordered(U.mech, "current_date - 2");
    for (const other of [U.sup, U.pt, U.mech]) {
      await db.as(other);
      expect(await db.fails("select public.override_proof_block($1)", [U.mech])).toMatch(/Only the Team Principal or the admin/);
    }
    await db.as(U.admin);
    await db.q("select public.override_proof_block($1)", [U.mech]);
    const draft = await makeDraft(db, U.mech);
    await db.as(U.mech);
    expect((await db.one("select public.submit_request($1) as s", [draft])).s).toBe("submitted");
  });

  it("confirmed proof clears the overdue count", async () => {
    const id = await ordered(U.mech, "current_date - 2");
    const proof = await addProof(U.mech, id);
    await db.as(U.ops);
    await db.q("select public.confirm_delivery_proof($1)", [proof]);
    const n = await db.one("select public.overdue_count($1) as n", [U.mech]);
    expect(n.n).toBe(0);
  });
});

describe("returns", () => {
  async function askForReturn(id: string, userId: string = U.mech) {
    await db.as(userId);
    const { request_return: rid } = await db.one<{ request_return: string }>(
      "select public.request_return($1, 'Wrong size', $2, 'label.pdf')",
      [id, `${id}/label.pdf`],
    );
    return rid;
  }

  it("only the requester can ask, and a reason and proof are required", async () => {
    const id = await ordered();
    await db.as(U.pt);
    expect(await db.fails("select public.request_return($1, 'x', $2, 'l.pdf')", [id, `${id}/l.pdf`])).toMatch(/Only the person/);
    await db.as(U.mech);
    expect(await db.fails("select public.request_return($1, '', $2, 'l.pdf')", [id, `${id}/l.pdf`])).toMatch(/Say why/);
    expect(await db.fails("select public.request_return($1, 'x', '', '')", [id])).toMatch(/Add proof/);
  });

  it("the Team Principal approves with a refund, and it's Returned, not deleted", async () => {
    const id = await ordered();
    const rid = await askForReturn(id);
    expect(await status(id)).toBe("return_requested");
    await db.as(U.sup);
    expect(await db.fails("select public.decide_return($1, true, 100)", [rid])).toMatch(/Only the Team Principal/);
    await db.as(U.tp);
    await db.q("select public.decide_return($1, true, 1500, 'Fine')", [rid]);
    await db.asSystem();
    const r = await db.one("select status, refund_pence from public.requests where id = $1", [id]);
    expect(r).toEqual({ status: "returned", refund_pence: "1500" });
  });

  it("declining puts it back where it was", async () => {
    const id = await ordered();
    const rid = await askForReturn(id);
    await db.as(U.tp);
    await db.q("select public.decide_return($1, false, null, 'Keep it')", [rid]);
    expect(await status(id)).toBe("ordered");
  });

  it("the supervisor decides returns on the Team Principal's own requests", async () => {
    const id = await makeDraft(db, U.tp);
    await db.as(U.tp);
    await db.q("select public.submit_request($1)", [id]);
    await db.as(U.sup);
    await db.q("select public.review_request($1, 'approve', '')", [id]);
    await db.q("select public.mark_ordered($1, current_date + 3)", [id]);
    const rid = await askForReturn(id, U.tp);
    await db.as(U.tp);
    expect(await db.fails("select public.decide_return($1, true, 0)", [rid])).toMatch(/supervisor decides/);
    await db.as(U.sup);
    await db.q("select public.decide_return($1, true, 0)", [rid]);
    expect(await status(id)).toBe("returned");
  });
});
