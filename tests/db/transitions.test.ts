/**
 * The approval flow: who can move a request from one status to the next.
 * These are the core rules of the app (spec §6).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SUPPLIER, TestDb, U, makeDraft } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

async function status(id: string): Promise<string> {
  await db.asSystem();
  return (await db.one<{ status: string }>("select status from public.requests where id = $1", [id])).status;
}

async function submit(userId: string, id: string) {
  await db.as(userId);
  return (await db.one<{ submit_request: string }>("select public.submit_request($1)", [id])).submit_request;
}

async function review(userId: string, id: string, decision: string, comment = "") {
  await db.as(userId);
  return (await db.one<{ review_request: string }>("select public.review_request($1, $2, $3)", [id, decision, comment]))
    .review_request;
}

/** A head's request that has reached Supervisor Approval. */
async function atSupervisor() {
  const id = await makeDraft(db, U.mech);
  await submit(U.mech, id);
  await review(U.tp, id, "approve");
  return id;
}

describe("submitting", () => {
  it("a head's request goes to Team Principal Approval and gets a reference", async () => {
    const id = await makeDraft(db, U.mech);
    expect(await submit(U.mech, id)).toBe("submitted");
    const r = await db.one<{ ref: string; stamped: boolean }>(
      "select ref, submitted_at is not null as stamped from public.requests where id = $1",
      [id],
    );
    expect(r.ref).toMatch(/^R-\d{3}$/);
    expect(r.stamped).toBe(true);
  });

  it("the Team Principal's own request skips straight to Supervisor Approval", async () => {
    const id = await makeDraft(db, U.tp);
    expect(await submit(U.tp, id)).toBe("awaiting_supervisor");
  });

  it("the supervisor's own request needs no approval at all", async () => {
    const id = await makeDraft(db, U.sup);
    expect(await submit(U.sup, id)).toBe("approved");
  });

  it("only the requester can submit", async () => {
    const id = await makeDraft(db, U.mech);
    for (const other of [U.tp, U.sup, U.admin]) {
      await db.as(other);
      expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/Only the person who made/);
    }
  });

  it("needs every required field and at least one complete item", async () => {
    const noItems = await makeDraft(db, U.mech, { items: [] });
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [noItems])).toMatch(/at least one item/);

    const noPurpose = await makeDraft(db, U.mech);
    await db.q("update public.requests set purpose = '' where id = $1", [noPurpose]);
    expect(await db.fails("select public.submit_request($1)", [noPurpose])).toMatch(/what it's for/);

    const noPrice = await makeDraft(db, U.mech);
    await db.q("update public.request_items set unit_price_pence = null where request_id = $1", [noPrice]);
    expect(await db.fails("select public.submit_request($1)", [noPrice])).toMatch(/unit price/);
  });

  it("can't submit twice", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/already been submitted/);
  });

  it("fully sponsored items are logged, not submitted", async () => {
    const id = await makeDraft(db, U.mech, { sponsorship: "full" });
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/Sponsorship page/);
  });

  it("submitting takes the request's items off the to-buy list", async () => {
    await db.as(U.mech);
    const { id: item } = await db.one<{ id: string }>(
      `insert into public.to_buy_items (season_id, name, department_id) select current_season_id(), 'Bolts', department_id from public.members where id = $1 returning id`,
      [U.mech],
    );
    const { create_request_from_to_buy: rid } = await db.one<{ create_request_from_to_buy: string }>(
      "select public.create_request_from_to_buy($1)",
      [[item]],
    );
    await db.q("update public.requests set title = 'Bolts', supplier_id = $2, purpose = 'x' where id = $1", [rid, SUPPLIER.rs]);
    await db.q("update public.request_items set unit_price_pence = 100 where request_id = $1", [rid]);
    await submit(U.mech, rid);
    const onList = await db.q(
      `select t.id from public.to_buy_items t left join public.requests r on r.id = t.request_id
        where t.id = $1 and (t.request_id is null or r.status = 'draft')`,
      [item],
    );
    expect(onList).toHaveLength(0);
  });
});

describe("Team Principal Approval", () => {
  it("only the Team Principal can give it", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    for (const other of [U.sup, U.admin, U.pt, U.mech]) {
      await db.as(other);
      expect(await db.fails("select public.review_request($1, 'approve', '')", [id])).toMatch(/Only the Team Principal/);
    }
    expect(await review(U.tp, id, "approve")).toBe("awaiting_supervisor");
  });

  it("nothing reaches the supervisor without it", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    await db.as(U.sup);
    expect(await db.fails("select public.review_request($1, 'approve', '')", [id])).toMatch(/Only the Team Principal/);
    expect(await status(id)).toBe("submitted");
  });

  it("requesting changes or rejecting needs a comment", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    await db.as(U.tp);
    expect(await db.fails("select public.review_request($1, 'changes', '  ')", [id])).toMatch(/Add a comment/);
    expect(await db.fails("select public.review_request($1, 'reject', '')", [id])).toMatch(/Add a comment/);
  });

  it("rejecting is final", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    expect(await review(U.tp, id, "reject", "Not needed")).toBe("rejected");
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/already been submitted/);
    expect(await db.fails("select public.cancel_request($1)", [id])).toMatch(/can't be cancelled/);
    await db.as(U.tp);
    expect(await db.fails("select public.review_request($1, 'approve', '')", [id])).toMatch(/isn't waiting/);
  });

  it("changes requested go back to the Team Principal on resubmit", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    expect(await review(U.tp, id, "changes", "Add the datasheet")).toBe("changes_requested");
    // The requester can edit again.
    await db.as(U.mech);
    expect(await db.count("update public.requests set notes = 'added' where id = $1", [id])).toBe(1);
    expect(await submit(U.mech, id)).toBe("submitted");
  });
});

describe("Supervisor Approval", () => {
  it("only the supervisor can give it", async () => {
    const id = await atSupervisor();
    for (const other of [U.tp, U.admin, U.ops]) {
      await db.as(other);
      expect(await db.fails("select public.review_request($1, 'approve', '')", [id])).toMatch(/Only the supervisor/);
    }
    expect(await review(U.sup, id, "approve")).toBe("approved");
  });

  it("nobody approves their own request", async () => {
    // A Team Principal request is at Supervisor Approval; make the TP the supervisor's role-holder to try.
    const id = await makeDraft(db, U.sup);
    await db.asSystem();
    await db.q("update public.requests set status = 'awaiting_supervisor' where id = $1", [id]);
    await db.as(U.sup);
    expect(await db.fails("select public.review_request($1, 'approve', '')", [id])).toMatch(/your own request/);
  });

  it("if the supervisor asks for changes and nothing changes, it goes back to the supervisor", async () => {
    const id = await atSupervisor();
    await review(U.sup, id, "changes", "Add a delivery note");
    await db.as(U.mech);
    await db.q("update public.requests set notes = 'Deliver to the workshop' where id = $1", [id]);
    expect(await submit(U.mech, id)).toBe("awaiting_supervisor");
  });

  it("if the supervisor asks for changes and the items change, Team Principal Approval is needed again", async () => {
    const id = await atSupervisor();
    await review(U.sup, id, "changes", "Get two");
    await db.as(U.mech);
    await db.q("update public.request_items set quantity = quantity + 1 where request_id = $1", [id]);
    expect(await submit(U.mech, id)).toBe("submitted");
    const activity = await db.q<{ message: string }>(
      "select message from public.request_activity where request_id = $1 order by created_at desc, id limit 3",
      [id],
    );
    expect(activity.some((a) => a.message.includes("Sent back for Team Principal Approval"))).toBe(true);
  });

  it("the Team Principal's own request stays with the supervisor after changes, even if the items change", async () => {
    const id = await makeDraft(db, U.tp);
    await submit(U.tp, id);
    await review(U.sup, id, "changes", "Cheaper please");
    await db.as(U.tp);
    await db.q("update public.request_items set unit_price_pence = 500 where request_id = $1", [id]);
    expect(await submit(U.tp, id)).toBe("awaiting_supervisor");
  });
});

describe("cancelling", () => {
  it("only the requester can cancel, any time before it's ordered", async () => {
    const id = await atSupervisor();
    await db.as(U.tp);
    expect(await db.fails("select public.cancel_request($1)", [id])).toMatch(/Only the person who made/);
    await db.as(U.mech);
    await db.q("select public.cancel_request($1)", [id]);
    expect(await status(id)).toBe("cancelled");
  });

  it("after it's ordered there's no cancelling", async () => {
    const id = await atSupervisor();
    await db.asSystem();
    await db.q("update public.requests set status = 'ordered' where id = $1", [id]);
    await db.as(U.mech);
    expect(await db.fails("select public.cancel_request($1)", [id])).toMatch(
      /has been ordered and can't be cancelled. If it needs to go back, request a return/,
    );
  });

  it("can put the items back on the to-buy list", async () => {
    const id = await makeDraft(db, U.mech, { items: [{ name: "Spring", quantity: 4, unit_price_pence: 300 }] });
    await submit(U.mech, id);
    await db.as(U.mech);
    const { cancel_request: n } = await db.one<{ cancel_request: number }>("select public.cancel_request($1, true)", [id]);
    expect(n).toBe(1);
    const item = await db.one("select name, quantity, added_by from public.to_buy_items where name = 'Spring'");
    expect(item).toEqual({ name: "Spring", quantity: 4, added_by: U.mech });
  });

  it("submitted requests can never be deleted", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    await db.as(U.mech);
    expect(await db.count("delete from public.requests where id = $1", [id])).toBe(0);
  });
});

describe("urgent flag", () => {
  it("only the Team Principal can set it", async () => {
    const id = await makeDraft(db, U.mech);
    await submit(U.mech, id);
    for (const other of [U.sup, U.admin, U.mech]) {
      await db.as(other);
      expect(await db.fails("select public.set_urgent($1, true)", [id])).toMatch(/Only the Team Principal/);
    }
    await db.as(U.tp);
    await db.q("select public.set_urgent($1, true)", [id]);
    expect((await db.one("select urgent from public.requests where id = $1", [id])).urgent).toBe(true);
  });
});

describe("activity and audit", () => {
  it("every step is in the activity timeline and the audit log, with who did it", async () => {
    const id = await atSupervisor();
    await review(U.sup, id, "approve");
    await db.asSystem();
    const acts = await db.q<{ actor_id: string; pill: string }>(
      "select actor_id, pill from public.request_activity where request_id = $1 order by created_at, id",
      [id],
    );
    expect(acts.map((a) => a.actor_id)).toEqual([U.mech, U.tp, U.sup]);
    const audit = await db.q<{ action: string; actor_id: string }>(
      "select action, actor_id from public.audit_log where record_id = $1 and action like 'Approved%' order by id",
      [id],
    );
    expect(audit).toEqual([
      { action: "Approved (Team Principal Approval)", actor_id: U.tp },
      { action: "Approved (Supervisor Approval)", actor_id: U.sup },
    ]);
  });

  it("anyone can comment, but nobody can edit or delete comments", async () => {
    const id = await makeDraft(db, U.mech);
    await db.as(U.pt);
    const { id: c } = await db.one<{ id: string }>(
      "insert into public.comments (request_id, body) values ($1, 'Looks good') returning id",
      [id],
    );
    expect(await db.fails("update public.comments set body = 'x' where id = $1", [c])).toMatch(/permission denied/);
    expect(await db.fails("delete from public.comments where id = $1", [c])).toMatch(/permission denied/);
  });
});

describe("sponsor money", () => {
  it("splits the cost when the sponsor doesn't have enough left", async () => {
    // Example Sponsor Ltd has £500 in the seed.
    const id = await makeDraft(db, U.mech, {
      supplier: SUPPLIER.sponsorMoney,
      sponsorship: "sponsor_money",
      items: [{ name: "Big thing", quantity: 1, unit_price_pence: 50000 }], // £600 with VAT
    });
    const r = await db.one("select total_pence, sponsor_amount_pence, budget_amount_pence from public.requests where id = $1", [id]);
    expect(r).toEqual({ total_pence: "60000", sponsor_amount_pence: "50000", budget_amount_pence: "10000" });
  });

  it("can only be used when the supplier is a sponsor", async () => {
    const id = await makeDraft(db, U.mech, { supplier: SUPPLIER.rs, sponsorship: "sponsor_money" });
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/supplier is that sponsor/);
  });

  it("still needs both approvals", async () => {
    const id = await makeDraft(db, U.mech, { supplier: SUPPLIER.sponsorMoney, sponsorship: "sponsor_money" });
    expect(await submit(U.mech, id)).toBe("submitted");
  });
});

describe("copy to to-buy list", () => {
  it("copies a rejected request's items for whoever clicks, but not an open request", async () => {
    const id = await makeDraft(db, U.mech, { items: [{ name: "Carbon sheet", quantity: 1, unit_price_pence: 42000 }] });
    await submit(U.mech, id);
    await db.as(U.pt);
    expect(await db.fails("select public.copy_request_to_to_buy($1)", [id])).toMatch(/Only past requests/);
    await review(U.tp, id, "reject", "Too expensive");
    await db.as(U.pt);
    await db.q("select public.copy_request_to_to_buy($1)", [id]);
    const item = await db.one("select added_by from public.to_buy_items where name = 'Carbon sheet'");
    expect(item.added_by).toBe(U.pt);
  });
});
