/**
 * Row Level Security: who can and can't read and write each table directly.
 * (Status changes are tested in transitions.test.ts.)
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEPT, PAST_SEASON, SEASON, TestDb, U, makeDraft } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

describe("reading", () => {
  it("anonymous visitors can't read anything", async () => {
    await db.as(null);
    expect(await db.fails("select * from public.requests")).toMatch(/permission denied/);
    expect(await db.fails("select * from public.members")).toMatch(/permission denied/);
  });

  it("every member can see every request, including other people's drafts", async () => {
    const id = await makeDraft(db, U.mech);
    await db.as(U.pt);
    const rows = await db.q("select id from public.requests where id = $1", [id]);
    expect(rows).toHaveLength(1);
  });

  it("inactive members see nothing", async () => {
    await db.asSystem();
    await db.q("update public.members set active = false where id = $1", [U.pt]);
    await db.as(U.pt);
    expect(await db.q("select * from public.requests")).toHaveLength(0);
    expect(await db.q("select * from public.members")).toHaveLength(0);
  });

  it("only the admin can read the audit log", async () => {
    await db.as(U.tp);
    expect(await db.q("select * from public.audit_log limit 1")).toHaveLength(0);
    await db.as(U.admin);
    expect((await db.q("select * from public.audit_log limit 1")).length).toBe(1);
  });

  it("only the admin can read invites, and nobody reads email confirmations", async () => {
    await db.asSystem();
    await db.q(
      `insert into public.invites (member_id, token_hash, expires_at) values ($1, 'rls-test-token', now() + interval '7 days')`,
      [U.pt],
    );
    await db.as(U.tp);
    expect(await db.q("select * from public.invites")).toHaveLength(0);
    await db.as(U.admin);
    expect(await db.q("select * from public.invites where token_hash = 'rls-test-token'")).toHaveLength(1);
    expect(await db.fails("select * from public.email_confirmations")).toMatch(/permission denied/);
  });
});

describe("audit log", () => {
  it("records every change with who made it", async () => {
    const id = await makeDraft(db, U.mech);
    await db.q("update public.requests set title = 'Renamed' where id = $1", [id]);
    await db.asSystem();
    const row = await db.one<{ actor_id: string; old_value: string; new_value: string }>(
      `select actor_id, old_value, new_value from public.audit_log
        where table_name = 'requests' and record_id = $1 and field = 'title'`,
      [id],
    );
    expect(row).toEqual({ actor_id: U.mech, old_value: "Test request", new_value: "Renamed" });
  });

  it("can't be changed or deleted by anyone, including the admin and the database owner", async () => {
    await db.as(U.admin);
    expect(await db.fails("update public.audit_log set action = 'x'")).toMatch(/permission denied/);
    expect(await db.fails("delete from public.audit_log")).toMatch(/permission denied/);
    await db.asSystem();
    expect(await db.fails("update public.audit_log set action = 'x'")).toMatch(/append-only/);
    expect(await db.fails("delete from public.audit_log")).toMatch(/append-only/);
    expect(await db.fails("truncate public.audit_log")).toMatch(/append-only/);
  });
});

describe("requests", () => {
  it("the requester is always the caller, whatever the client sends", async () => {
    await db.as(U.mech);
    expect(
      await db.fails(
        `insert into public.requests (season_id, title, requester_id) values ($1, 'x', $2)`,
        [SEASON, U.tp],
      ),
    ).toMatch(/permission denied/);
    const id = await makeDraft(db, U.mech);
    const row = await db.one<{ requester_id: string }>(
      "select requester_id from public.requests where id = $1",
      [id],
    );
    expect(row.requester_id).toBe(U.mech);
  });

  it("the client can never set status, ref or totals directly", async () => {
    const id = await makeDraft(db, U.mech);
    expect(await db.fails("update public.requests set status = 'approved' where id = $1", [id])).toMatch(
      /permission denied/,
    );
    expect(await db.fails("update public.requests set ref = 'R-999' where id = $1", [id])).toMatch(
      /permission denied/,
    );
    expect(await db.fails("update public.requests set total_pence = 1 where id = $1", [id])).toMatch(
      /permission denied/,
    );
    expect(await db.fails("update public.requests set urgent = true where id = $1", [id])).toMatch(
      /permission denied/,
    );
  });

  it("nobody can change someone else's request", async () => {
    const id = await makeDraft(db, U.mech);
    for (const other of [U.tp, U.sup, U.admin, U.pt]) {
      await db.as(other);
      expect(await db.count("update public.requests set title = 'hijack' where id = $1", [id])).toBe(0);
      expect(
        await db.fails(
          `insert into public.request_items (request_id, name, quantity, unit_price_pence) values ($1, 'x', 1, 1)`,
          [id],
        ),
      ).toMatch(/row-level security/);
      expect(await db.count("delete from public.requests where id = $1", [id])).toBe(0);
    }
  });

  it("totals are calculated by the database (VAT added on top)", async () => {
    const id = await makeDraft(db, U.mech, {
      items: [
        { name: "A", quantity: 6, unit_price_pence: 285 },
        { name: "B", quantity: 1, unit_price_pence: 1450 },
      ],
    });
    await db.q(
      "update public.requests set shipping_included = false, shipping_pence = 495 where id = $1",
      [id],
    );
    const r = await db.one("select subtotal_pence, vat_pence, total_pence from public.requests where id = $1", [
      id,
    ]);
    expect(r).toEqual({ subtotal_pence: "3160", vat_pence: "632", total_pence: "4287" });
  });

  it("totals work VAT backwards when prices include VAT", async () => {
    const id = await makeDraft(db, U.mech, { items: [{ name: "A", quantity: 1, unit_price_pence: 12000 }] });
    await db.q("update public.requests set prices_include_vat = true where id = $1", [id]);
    const r = await db.one("select vat_pence, total_pence from public.requests where id = $1", [id]);
    expect(r).toEqual({ vat_pence: "2000", total_pence: "12000" });
  });

  it("only drafts can be deleted, and only by the requester", async () => {
    const id = await makeDraft(db, U.mech);
    await db.asSystem();
    await db.q("update public.requests set status = 'submitted' where id = $1", [id]);
    await db.as(U.mech);
    expect(await db.count("delete from public.requests where id = $1", [id])).toBe(0);

    const draft = await makeDraft(db, U.mech);
    expect(await db.count("delete from public.requests where id = $1", [draft])).toBe(1);
  });

  it("can't be edited once submitted", async () => {
    const id = await makeDraft(db, U.mech);
    await db.asSystem();
    await db.q("update public.requests set status = 'submitted' where id = $1", [id]);
    await db.as(U.mech);
    expect(await db.count("update public.requests set title = 'x' where id = $1", [id])).toBe(0);
  });

  it("past seasons are read-only", async () => {
    await db.asSystem();
    await db.q("insert into public.seasons (id, name, is_current) values ($1, '2025/26', false)", [PAST_SEASON]);
    await db.as(U.mech);
    expect(
      await db.fails(`insert into public.requests (season_id, title) values ($1, 'old')`, [PAST_SEASON]),
    ).toMatch(/row-level security/);
    expect(
      await db.fails(`insert into public.to_buy_items (season_id, name, department_id) values ($1, 'old', $2)`, [
        PAST_SEASON,
        DEPT.mechanical,
      ]),
    ).toMatch(/row-level security/);
  });
});

describe("to-buy list", () => {
  async function addItem(userId: string) {
    await db.as(userId);
    const { id } = await db.one<{ id: string }>(
      `insert into public.to_buy_items (season_id, name, department_id) values ($1, 'Bolts', $2) returning id`,
      [SEASON, DEPT.mechanical],
    );
    return id;
  }

  it("records who added an item automatically", async () => {
    const id = await addItem(U.mech);
    const row = await db.one<{ added_by: string }>("select added_by from public.to_buy_items where id = $1", [id]);
    expect(row.added_by).toBe(U.mech);
  });

  it("anyone can delete their own items, but not other people's", async () => {
    const mine = await addItem(U.mech);
    const theirs = await addItem(U.pt);
    await db.as(U.mech);
    expect(await db.count("delete from public.to_buy_items where id = $1", [theirs])).toBe(0);
    expect(await db.count("delete from public.to_buy_items where id = $1", [mine])).toBe(1);
  });

  it("the Team Principal and the admin can delete any item", async () => {
    const a = await addItem(U.mech);
    const b = await addItem(U.mech);
    await db.as(U.tp);
    expect(await db.count("delete from public.to_buy_items where id = $1", [a])).toBe(1);
    await db.as(U.admin);
    expect(await db.count("delete from public.to_buy_items where id = $1", [b])).toBe(1);
  });

  it("the supervisor can't delete other people's items", async () => {
    const a = await addItem(U.mech);
    await db.as(U.sup);
    expect(await db.count("delete from public.to_buy_items where id = $1", [a])).toBe(0);
  });
});

describe("admin-only tables", () => {
  it("only the admin edits settings and departments", async () => {
    await db.as(U.tp);
    expect(await db.count("update public.settings set at_risk_days = 9")).toBe(0);
    expect(await db.fails("insert into public.departments (name) values ('Aero')")).toMatch(/row-level security/);
    await db.as(U.admin);
    expect(await db.count("update public.settings set at_risk_days = 4")).toBe(1);
    expect(await db.count("insert into public.departments (name) values ('Aero')")).toBe(1);
  });

  it("the admin, Team Principal and Operations Head can set budgets; others can't", async () => {
    for (const who of [U.admin, U.tp, U.ops]) {
      await db.as(who);
      expect(await db.count("update public.budgets set amount_pence = amount_pence where season_id = $1", [SEASON])).toBeGreaterThan(0);
    }
    for (const who of [U.pt, U.sup]) {
      await db.as(who);
      expect(await db.count("update public.budgets set amount_pence = amount_pence where season_id = $1", [SEASON])).toBe(0);
    }
  });

  it("only the admin marks suppliers as sponsors", async () => {
    await db.as(U.mech);
    expect(await db.count("update public.suppliers set is_sponsor = true")).toBe(0);
    await db.as(U.admin);
    expect(await db.count("update public.suppliers set is_sponsor = true where name = 'PCBWay'")).toBe(1);
  });

  it("members can't edit members directly, not even themselves", async () => {
    await db.as(U.mech);
    expect(await db.fails("update public.members set is_admin = true where id = $1", [U.mech])).toMatch(
      /permission denied/,
    );
    await db.as(U.admin);
    expect(await db.fails("update public.members set role = 'supervisor' where id = $1", [U.mech])).toMatch(
      /permission denied/,
    );
  });
});
