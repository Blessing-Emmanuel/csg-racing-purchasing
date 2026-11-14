/** Starting a new season and the carry-over choices. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEPT, SEASON, TestDb, U, makeDraft } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

async function orderedRequest() {
  const id = await makeDraft(db, U.mech);
  await db.as(U.mech);
  await db.q("select public.submit_request($1)", [id]);
  await db.as(U.tp);
  await db.q("select public.review_request($1, 'approve', '')", [id]);
  await db.as(U.sup);
  await db.q("select public.review_request($1, 'approve', '')", [id]);
  await db.q("select public.mark_ordered($1, current_date + 30)", [id]);
  return id;
}

describe("new season", () => {
  it("only the admin can start one", async () => {
    await db.as(U.tp);
    expect(await db.fails("select public.start_new_season('2027/28')")).toMatch(/Only the admin/);
  });

  it("makes the new season current, the old one read-only, and carries things over", async () => {
    const ordered = await orderedRequest();
    await db.as(U.mech);
    const { id: item } = await db.one<{ id: string }>(
      "insert into public.to_buy_items (season_id, name, department_id) values ($1, 'Bolts', $2) returning id",
      [SEASON, DEPT.mechanical],
    );
    await db.as(U.admin);
    const { start_new_season: newId } = await db.one<{ start_new_season: string }>("select public.start_new_season('2027/28', true, true)");
    await db.asSystem();
    expect((await db.one("select is_current from public.seasons where id = $1", [SEASON])).is_current).toBe(false);
    expect((await db.one("select season_id from public.to_buy_items where id = $1", [item])).season_id).toBe(newId);
    const r = await db.one<{ season_id: string; ref: string; carried_over_from: string }>(
      "select season_id, ref, carried_over_from from public.requests where id = $1",
      [ordered],
    );
    expect(r.season_id).toBe(newId);
    expect(r.ref).toMatch(/^R-\d{3}$/); // numbering restarts in the new season
    expect(r.carried_over_from).toMatch(/^2026\/27 R-\d{3}$/);

    // The old season is now read-only.
    await db.as(U.mech);
    expect(
      await db.fails("insert into public.to_buy_items (season_id, name, department_id) values ($1, 'x', $2)", [SEASON, DEPT.mechanical]),
    ).toMatch(/row-level security/);
  });

  it("leaves things behind when the boxes are unticked", async () => {
    const ordered = await orderedRequest();
    await db.as(U.admin);
    await db.q("select public.start_new_season('2027/28', false, false)");
    await db.asSystem();
    expect((await db.one("select season_id from public.requests where id = $1", [ordered])).season_id).toBe(SEASON);
  });
});
