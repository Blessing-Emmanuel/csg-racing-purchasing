/** Sponsor money, sponsored items and the finance acknowledgement. */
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

describe("sponsor money", () => {
  it("anyone can log it against a sponsor, not against a normal supplier", async () => {
    await db.as(U.pt);
    expect(await db.fails("select public.log_sponsor_money($1, 1000)", [SUPPLIER.rs])).toMatch(/Pick a sponsor/);
    const { log_sponsor_money: ref } = await db.one<{ log_sponsor_money: string }>("select public.log_sponsor_money($1, 25000, 'Top-up')", [
      SUPPLIER.sponsorMoney,
    ]);
    expect(ref).toMatch(/^S-\d{3}$/);
    const { b } = await db.one<{ b: string }>("select public.sponsor_balance($1, public.current_season_id()) as b", [SUPPLIER.sponsorMoney]);
    expect(Number(b)).toBe(75000); // £500 seeded + £250
  });

  it("cash isn't tied to the sponsor, so it doesn't add to their store credit", async () => {
    await db.as(U.pt);
    await db.q("select public.log_sponsor_money($1, 30000, 'Cash gift', 'cash')", [SUPPLIER.sponsorMoney]);
    const { kind } = await db.one<{ kind: string }>("select kind from public.sponsor_funds where notes = 'Cash gift'");
    expect(kind).toBe("cash");
    const { b } = await db.one<{ b: string }>("select public.sponsor_balance($1, public.current_season_id()) as b", [SUPPLIER.sponsorMoney]);
    expect(Number(b)).toBe(50000); // only the £500 seeded store credit
  });

  it("is used up once a request paying with it is approved", async () => {
    const id = await makeDraft(db, U.mech, {
      supplier: SUPPLIER.sponsorMoney,
      sponsorship: "sponsor_money",
      items: [{ name: "Credit item", quantity: 1, unit_price_pence: 10000 }], // £120 with VAT
    });
    await db.as(U.mech);
    await db.q("select public.submit_request($1)", [id]);
    await db.as(U.tp);
    await db.q("select public.review_request($1, 'approve', '')", [id]);
    await db.as(U.sup);
    await db.q("select public.review_request($1, 'approve', '')", [id]);
    const { b } = await db.one<{ b: string }>("select public.sponsor_balance($1, public.current_season_id()) as b", [SUPPLIER.sponsorMoney]);
    expect(Number(b)).toBe(50000 - 12000);
  });
});

describe("sponsored items", () => {
  it("fully sponsored items are logged without approval, with their full value", async () => {
    const id = await makeDraft(db, U.mech, {
      supplier: SUPPLIER.sponsorPartial,
      sponsorship: "full",
      items: [{ name: "Data logger", quantity: 1, unit_price_pence: 40000 }],
    });
    await db.as(U.mech);
    const { log_full_sponsorship: ref } = await db.one<{ log_full_sponsorship: string }>("select public.log_full_sponsorship($1)", [id]);
    const s = await db.one("select kind, full_value_pence, team_paid_pence from public.sponsored_items where ref = $1", [ref]);
    expect(s).toEqual({ kind: "full", full_value_pence: "48000", team_paid_pence: "0" });
    expect(await db.q("select id from public.requests where id = $1", [id])).toHaveLength(0);
  });

  it("only the requester can log their draft", async () => {
    const id = await makeDraft(db, U.mech, { supplier: SUPPLIER.sponsorPartial, sponsorship: "full" });
    await db.as(U.pt);
    expect(await db.fails("select public.log_full_sponsorship($1)", [id])).toMatch(/Only the person/);
  });

  it("partly sponsored requests need both approvals and appear in the log", async () => {
    const id = await makeDraft(db, U.mech, { supplier: SUPPLIER.sponsorPartial, sponsorship: "partial" });
    await db.as(U.mech);
    expect(await db.fails("select public.submit_request($1)", [id])).toMatch(/full value/);
    await db.q("update public.requests set sponsor_full_value_pence = 5000 where id = $1", [id]);
    expect((await db.one("select public.submit_request($1) as s", [id])).s).toBe("submitted");
    const s = await db.one("select kind, full_value_pence, team_paid_pence from public.sponsored_items where request_id = $1", [id]);
    expect(s).toEqual({ kind: "partial", full_value_pence: "5000", team_paid_pence: "2400" });
  });
});

describe("acknowledging", () => {
  it("only the finance flag holder can acknowledge", async () => {
    await db.as(U.mech);
    const { log_sponsor_money: ref } = await db.one<{ log_sponsor_money: string }>("select public.log_sponsor_money($1, 100)", [SUPPLIER.sponsorMoney]);
    const { id } = await db.one<{ id: string }>("select id from public.sponsor_funds where ref = $1", [ref]);
    for (const other of [U.admin, U.tp, U.sup, U.mech]) {
      await db.as(other);
      expect(await db.fails("select public.acknowledge_sponsorship('funds', $1)", [id])).toMatch(/Only the finance/);
    }
    await db.as(U.ops);
    await db.q("select public.acknowledge_sponsorship('funds', $1)", [id]);
    const row = await db.one("select acknowledged_by from public.sponsor_funds where id = $1", [id]);
    expect(row.acknowledged_by).toBe(U.ops);
  });
});
