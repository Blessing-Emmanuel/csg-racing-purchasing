/**
 * Helpers for database tests.
 *
 * Each test opens a transaction, acts as one of the seeded users (by setting
 * the same JWT claims Supabase would), and rolls everything back at the end.
 * That means tests can't affect each other or the seeded data.
 *
 * Needs the local database: run `npx supabase start` first.
 */
import { Client } from "pg";

export const DB_URL =
  process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

// Seeded placeholder users (see supabase/seed.sql). members.id = auth user id.
export const U = {
  admin: "00000000-0000-0000-0000-00000000a001", // Electrical Head + admin
  tp: "00000000-0000-0000-0000-00000000a002", // Team Principal
  sup: "00000000-0000-0000-0000-00000000a003", // Supervisor
  mech: "00000000-0000-0000-0000-00000000a004", // Mechanical Head
  ops: "00000000-0000-0000-0000-00000000a005", // Operations Head (finance)
  pt: "00000000-0000-0000-0000-00000000a006", // Powertrain Head
} as const;

export const SEASON = "00000000-0000-0000-0000-000000002627";
export const PAST_SEASON = "00000000-0000-0000-0000-000000002526";
export const DEPT = {
  electrical: "00000000-0000-0000-0000-0000000000d1",
  mechanical: "00000000-0000-0000-0000-0000000000d2",
  powertrain: "00000000-0000-0000-0000-0000000000d3",
  operations: "00000000-0000-0000-0000-0000000000d4",
  teamWide: "00000000-0000-0000-0000-0000000000d5",
} as const;
export const SUPPLIER = {
  rs: "00000000-0000-0000-0000-0000000000f1",
  sponsorMoney: "00000000-0000-0000-0000-0000000000f4",
  sponsorPartial: "00000000-0000-0000-0000-0000000000f5",
} as const;

export class TestDb {
  client: Client;
  constructor() {
    this.client = new Client({ connectionString: DB_URL });
  }

  async open() {
    await this.client.connect();
    await this.client.query("begin");
  }

  async close() {
    await this.client.query("rollback");
    await this.client.end();
  }

  /** Act as a signed-in user, or as nobody (anon) when `userId` is null. */
  async as(userId: string | null) {
    await this.client.query("reset role");
    const claims = userId
      ? { sub: userId, role: "authenticated", aud: "authenticated" }
      : { role: "anon" };
    await this.client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);
    await this.client.query(userId ? "set local role authenticated" : "set local role anon");
  }

  /** Act as the database owner (bypasses RLS), for setting up test data. */
  async asSystem() {
    await this.client.query("reset role");
    await this.client.query("select set_config('request.jwt.claims', '', true)");
  }

  async q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.client.query(sql, params);
    return res.rows as T[];
  }

  async one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
    const rows = await this.q<T>(sql, params);
    if (rows.length !== 1) throw new Error(`Expected 1 row, got ${rows.length}`);
    return rows[0];
  }

  /**
   * Runs a statement that is expected to fail, and returns the error message.
   * Uses a savepoint so the surrounding transaction keeps working.
   * Returns null if the statement succeeded.
   */
  async fails(sql: string, params: unknown[] = []): Promise<string | null> {
    await this.client.query("savepoint attempt");
    try {
      await this.client.query(sql, params);
      await this.client.query("release savepoint attempt");
      return null;
    } catch (e) {
      await this.client.query("rollback to savepoint attempt");
      return (e as Error).message;
    }
  }

  /** Number of rows a statement touched (0 means RLS silently filtered it out). */
  async count(sql: string, params: unknown[] = []): Promise<number> {
    const res = await this.client.query(sql, params);
    return res.rowCount ?? 0;
  }
}

/** Creates a draft request owned by `userId` and returns its id. */
export async function makeDraft(
  db: TestDb,
  userId: string,
  opts: {
    title?: string;
    department?: string;
    supplier?: string;
    items?: { name: string; quantity: number; unit_price_pence: number }[];
    sponsorship?: string;
  } = {},
): Promise<string> {
  await db.as(userId);
  const { id } = await db.one<{ id: string }>(
    `insert into public.requests (season_id, title, department_id, supplier_id, purpose, sponsorship)
     values ($1, $2, $3, $4, 'Testing', $5) returning id`,
    [
      SEASON,
      opts.title ?? "Test request",
      opts.department ?? DEPT.electrical,
      opts.supplier ?? SUPPLIER.rs,
      opts.sponsorship ?? "none",
    ],
  );
  const items = opts.items ?? [{ name: "Widget", quantity: 2, unit_price_pence: 1000 }];
  for (const [i, it] of items.entries()) {
    await db.q(
      `insert into public.request_items (request_id, position, name, quantity, unit_price_pence)
       values ($1, $2, $3, $4, $5)`,
      [id, i, it.name, it.quantity, it.unit_price_pence],
    );
  }
  return id;
}
