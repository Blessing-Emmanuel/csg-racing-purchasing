/** Reimbursement claims: who can submit, approve and pay. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEPT, SEASON, TestDb, U } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

async function draftClaim(userId: string, opts: { alreadyBought?: boolean; receipt?: boolean } = {}) {
  const bought = opts.alreadyBought ?? true;
  const receipt = opts.receipt ?? bought;
  await db.as(userId);
  const { id } = await db.one<{ id: string }>(
    `insert into public.reimbursement_claims (season_id, already_bought, item, department_id, where_bought, price_pence,
       bought_on, reason, receipt_path, receipt_name)
     values ($1, $2, 'Solder wire', $3, 'Local shop', 1299, current_date, 'Ran out mid-build', $4, $5) returning id`,
    [SEASON, bought, DEPT.mechanical, receipt ? "claims/receipt.jpg" : null, receipt ? "receipt.jpg" : null],
  );
  return id;
}

async function call(userId: string, sql: string, params: unknown[]) {
  await db.as(userId);
  const rows = await db.q<Record<string, string>>(sql, params);
  return Object.values(rows[0] ?? {})[0];
}

async function status(id: string) {
  await db.asSystem();
  return (await db.one<{ status: string }>("select status from public.reimbursement_claims where id = $1", [id])).status;
}

describe("claims", () => {
  it("go Team Principal → supervisor → paid, with a C- reference", async () => {
    const id = await draftClaim(U.mech);
    expect(await call(U.mech, "select public.submit_claim($1)", [id])).toBe("submitted");
    expect(await call(U.tp, "select public.review_claim($1, 'approve', '')", [id])).toBe("awaiting_supervisor");
    expect(await call(U.sup, "select public.review_claim($1, 'approve', '')", [id])).toBe("approved");
    await call(U.sup, "select public.mark_claim_paid($1, current_date)", [id]);
    expect(await status(id)).toBe("paid");
    expect((await db.one("select ref from public.reimbursement_claims where id = $1", [id])).ref).toMatch(/^C-\d{3}$/);
  });

  it("need a receipt when already bought", async () => {
    const id = await draftClaim(U.mech, { alreadyBought: true, receipt: false });
    await db.as(U.mech);
    expect(await db.fails("select public.submit_claim($1)", [id])).toMatch(/Add the receipt/);
  });

  it("about-to-buy claims can be approved without a receipt but not paid until one is added", async () => {
    const id = await draftClaim(U.mech, { alreadyBought: false });
    await call(U.mech, "select public.submit_claim($1)", [id]);
    await call(U.tp, "select public.review_claim($1, 'approve', '')", [id]);
    await call(U.sup, "select public.review_claim($1, 'approve', '')", [id]);
    await db.as(U.sup);
    expect(await db.fails("select public.mark_claim_paid($1, current_date)", [id])).toMatch(/until the receipt is added/);
    await call(U.mech, "select public.add_claim_receipt($1, 'claims/r.pdf', 'r.pdf', current_date)", [id]);
    await call(U.sup, "select public.mark_claim_paid($1, current_date)", [id]);
    expect(await status(id)).toBe("paid");
  });

  it("only the right person can approve each stage, and only the supervisor pays", async () => {
    const id = await draftClaim(U.mech);
    await call(U.mech, "select public.submit_claim($1)", [id]);
    for (const other of [U.sup, U.admin, U.ops]) {
      await db.as(other);
      expect(await db.fails("select public.review_claim($1, 'approve', '')", [id])).toMatch(/Only the Team Principal/);
    }
    await call(U.tp, "select public.review_claim($1, 'approve', '')", [id]);
    await db.as(U.tp);
    expect(await db.fails("select public.review_claim($1, 'approve', '')", [id])).toMatch(/Only the supervisor/);
    await call(U.sup, "select public.review_claim($1, 'approve', '')", [id]);
    await db.as(U.tp);
    expect(await db.fails("select public.mark_claim_paid($1, current_date)", [id])).toMatch(/Only the supervisor/);
  });

  it("nobody approves their own: the supervisor's claim only needs the Team Principal", async () => {
    const id = await draftClaim(U.sup);
    await call(U.sup, "select public.submit_claim($1)", [id]);
    await db.as(U.sup);
    expect(await db.fails("select public.review_claim($1, 'approve', '')", [id])).toMatch(/Only the Team Principal/);
    expect(await call(U.tp, "select public.review_claim($1, 'approve', '')", [id])).toBe("approved");
  });

  it("the Team Principal's claim goes straight to the supervisor", async () => {
    const id = await draftClaim(U.tp);
    expect(await call(U.tp, "select public.submit_claim($1)", [id])).toBe("awaiting_supervisor");
  });

  it("changes go back to whoever asked", async () => {
    const id = await draftClaim(U.mech);
    await call(U.mech, "select public.submit_claim($1)", [id]);
    await call(U.tp, "select public.review_claim($1, 'approve', '')", [id]);
    await db.as(U.sup);
    expect(await db.fails("select public.review_claim($1, 'changes', '')", [id])).toMatch(/Add a comment/);
    await call(U.sup, "select public.review_claim($1, 'changes', 'Wrong department')", [id]);
    await db.as(U.mech);
    expect(await db.count("update public.reimbursement_claims set department_id = $2 where id = $1", [id, DEPT.electrical])).toBe(1);
    expect(await call(U.mech, "select public.submit_claim($1)", [id])).toBe("awaiting_supervisor");
  });

  it("submitted claims can't be deleted or edited, and nobody else can touch yours", async () => {
    const id = await draftClaim(U.mech);
    await db.as(U.pt);
    expect(await db.count("update public.reimbursement_claims set item = 'x' where id = $1", [id])).toBe(0);
    await call(U.mech, "select public.submit_claim($1)", [id]);
    await db.as(U.mech);
    expect(await db.count("delete from public.reimbursement_claims where id = $1", [id])).toBe(0);
    expect(await db.count("update public.reimbursement_claims set item = 'x' where id = $1", [id])).toBe(0);
    expect(await db.fails("update public.reimbursement_claims set status = 'paid' where id = $1", [id])).toMatch(/permission denied/);
  });
});

describe("claim bank details", () => {
  const set = "select public.set_claim_bank_details($1, 'A Student', 'Test Bank', '12-34-56', '1234 5678')";

  it("only the claimant and the Supervisor can see them", async () => {
    const id = await draftClaim(U.mech);
    await db.as(U.mech);
    await db.q(set, [id]);
    const read = "select sort_code, account_number from public.claim_bank_details where claim_id = $1";
    await db.as(U.mech);
    expect(await db.q(read, [id])).toEqual([{ sort_code: "123456", account_number: "12345678" }]);
    await db.as(U.sup);
    expect((await db.q(read, [id])).length).toBe(1);
    for (const other of [U.tp, U.admin, U.pt]) {
      await db.as(other);
      expect((await db.q(read, [id])).length).toBe(0);
    }
  });

  it("only the claimant can set them, with valid numbers, and the audit log never has them", async () => {
    const id = await draftClaim(U.mech);
    await db.as(U.pt);
    expect(await db.fails(set, [id])).toMatch(/Only the person making the claim/);
    await db.as(U.mech);
    expect(await db.fails("select public.set_claim_bank_details($1, 'A', 'B', '123', '12345678')", [id])).toMatch(/6 digits/);
    await db.q(set, [id]);
    await db.asSystem();
    const { n } = await db.one<{ n: number }>("select count(*) as n from public.audit_log where (coalesce(new_value, '') || coalesce(old_value, '')) like '%12345678%'");
    expect(Number(n)).toBe(0);
  });
});
