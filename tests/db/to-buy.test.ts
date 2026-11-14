/** Turning to-buy items into a draft request. */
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

async function addItem(userId: string, name: string, extra = "") {
  await db.as(userId);
  const { id } = await db.one<{ id: string }>(
    `insert into public.to_buy_items (season_id, name, department_id, quantity, unit_price_pence, needed_by, lead_time_days${extra ? ", link" : ""})
     values ($1, $2, $3, 3, 250, current_date + 20, 7${extra ? ", $4" : ""}) returning id`,
    extra ? [SEASON, name, DEPT.mechanical, extra] : [SEASON, name, DEPT.mechanical],
  );
  return id;
}

describe("create request from selected", () => {
  it("makes a draft owned by the caller with the items' details carried over", async () => {
    const a = await addItem(U.mech, "Bolts", "https://example.com/bolts");
    const b = await addItem(U.pt, "Nuts");
    await db.as(U.tp);
    const { create_request_from_to_buy: id } = await db.one<{ create_request_from_to_buy: string }>(
      "select public.create_request_from_to_buy($1)",
      [[a, b]],
    );
    const r = await db.one("select requester_id, status, department_id, lead_time_days, total_pence from public.requests where id = $1", [id]);
    expect(r).toEqual({ requester_id: U.tp, status: "draft", department_id: DEPT.mechanical, lead_time_days: 7, total_pence: "1800" });
    const items = await db.q("select name, quantity, link from public.request_items where request_id = $1 order by position", [id]);
    expect(items).toEqual([
      { name: "Bolts", quantity: 3, link: "https://example.com/bolts" },
      { name: "Nuts", quantity: 3, link: "" },
    ]);
  });

  it("can't take items that are already in a draft", async () => {
    const a = await addItem(U.mech, "Bolts");
    await db.as(U.mech);
    await db.q("select public.create_request_from_to_buy($1)", [[a]]);
    expect(await db.fails("select public.create_request_from_to_buy($1)", [[a]])).toMatch(/still on the to-buy list/);
  });

  it("deleting the draft puts the items back on the list", async () => {
    const a = await addItem(U.mech, "Bolts");
    await db.as(U.mech);
    const { create_request_from_to_buy: id } = await db.one<{ create_request_from_to_buy: string }>(
      "select public.create_request_from_to_buy($1)",
      [[a]],
    );
    await db.q("delete from public.requests where id = $1", [id]);
    const row = await db.one("select request_id from public.to_buy_items where id = $1", [a]);
    expect(row.request_id).toBeNull();
  });

  it("anonymous callers can't use it", async () => {
    await db.as(null);
    expect(await db.fails("select public.create_request_from_to_buy($1)", [[]])).toMatch(/permission denied/);
  });
});
