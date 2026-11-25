/** Requests priced in another currency: the rate converts typed prices to pounds. */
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

/** A draft priced in US dollars: one item, $40.00 each, quantity 2. */
async function dollarDraft(): Promise<string> {
  const id = await makeDraft(db, U.mech, {
    supplier: SUPPLIER.rs,
    items: [{ name: "Sensor", quantity: 2, unit_price_pence: 0 }],
  });
  await db.asSystem();
  await db.q("update public.requests set currency = 'USD' where id = $1", [id]);
  await db.q("update public.request_items set unit_price_original = 40 where request_id = $1", [id]);
  return id;
}

describe("currency", () => {
  it("works out pound prices and totals from the rate", async () => {
    const id = await dollarDraft();
    await db.as(U.mech);
    await db.q("select public.set_exchange_rate($1, 0.75, '2026-11-25')", [id]);
    const item = await db.one<{ p: number }>("select unit_price_pence as p from public.request_items where request_id = $1", [id]);
    expect(Number(item.p)).toBe(3000); // $40 × 0.75
    const r = await db.one<{ subtotal_pence: number }>("select subtotal_pence from public.requests where id = $1", [id]);
    expect(Number(r.subtotal_pence)).toBe(6000);
  });

  it("only the requester (while editing) or the supervisor (when ordering) can set the rate", async () => {
    const id = await dollarDraft();
    await db.as(U.pt);
    expect(await db.fails("select public.set_exchange_rate($1, 0.75, '2026-11-25')", [id])).toMatch(/can't be changed now/);
  });

  it("No VAT: VAT is £0 and the total is items plus shipping and duty", async () => {
    const id = await makeDraft(db, U.mech, { items: [{ name: "Part", quantity: 2, unit_price_pence: 5000 }] });
    await db.as(U.mech);
    await db.q("update public.requests set no_vat = true, shipping_included = false, shipping_pence = 1500 where id = $1", [id]);
    const r = await db.one<{ vat_pence: number; total_pence: number }>("select vat_pence, total_pence from public.requests where id = $1", [id]);
    expect(Number(r.vat_pence)).toBe(0);
    expect(Number(r.total_pence)).toBe(11500);
  });
});
