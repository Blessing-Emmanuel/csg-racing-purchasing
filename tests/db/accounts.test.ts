/** Admin member functions: invites, roles, inactive members and transferring admin. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEPT, TestDb, U } from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = new TestDb();
  await db.open();
});
afterEach(async () => {
  await db.close();
});

// A fresh address each time, so local data left over from manual testing can't clash.
const freshEmail = () => `invitee.${Math.random().toString(36).slice(2, 10)}@example.test`;

async function invite(email = freshEmail()) {
  const { admin_invite_member: id } = await db.one<{ admin_invite_member: string }>(
    "select public.admin_invite_member($1, 'head', $2, false, false)",
    [email, DEPT.powertrain],
  );
  return id;
}

describe("invites", () => {
  it("only the admin can invite", async () => {
    for (const who of [U.tp, U.sup, U.mech]) {
      await db.as(who);
      expect(await db.fails("select public.admin_invite_member('x@example.test', 'head', $1)", [DEPT.mechanical])).toMatch(
        /Only the admin/,
      );
    }
  });

  it("the admin can invite a new member, who starts without an account", async () => {
    await db.as(U.admin);
    const email = freshEmail();
    const id = await invite(email.replace("invitee", "Invitee"));
    const m = await db.one("select uni_email, auth_user_id, role from public.members where id = $1", [id]);
    expect(m).toEqual({ uni_email: email, auth_user_id: null, role: "head" });
  });

  it("can't invite someone who already has an account", async () => {
    await db.as(U.admin);
    expect(await db.fails("select public.admin_invite_member('mechanical@example.test', 'head', $1)", [DEPT.mechanical])).toMatch(
      /already has an account/,
    );
  });

  it("a new invite replaces the old one", async () => {
    await db.as(U.admin);
    const id = await invite();
    await db.q("select public.admin_create_invite($1, 'hash-one')", [id]);
    await db.q("select public.admin_create_invite($1, 'hash-two')", [id]);
    const rows = await db.q<{ token_hash: string; live: boolean }>(
      "select token_hash, expires_at > now() as live from public.invites where member_id = $1 order by created_at, token_hash",
      [id],
    );
    expect(rows.find((r) => r.token_hash === "hash-one")?.live).toBe(false);
    expect(rows.find((r) => r.token_hash === "hash-two")?.live).toBe(true);
  });

  it("invites are logged in the audit log with the admin as the actor", async () => {
    await db.as(U.admin);
    const id = await invite();
    const row = await db.one<{ actor_id: string }>(
      "select actor_id from public.audit_log where action = 'Invited member' and record_id = $1",
      [id],
    );
    expect(row.actor_id).toBe(U.admin);
  });
});

describe("editing members", () => {
  it("only the admin can change roles and flags", async () => {
    await db.as(U.tp);
    expect(await db.fails("select public.admin_update_member($1, 'head', $2, true)", [U.mech, DEPT.mechanical])).toMatch(
      /Only the admin/,
    );
    await db.as(U.admin);
    await db.q("select public.admin_update_member($1, 'head', $2, true)", [U.mech, DEPT.mechanical]);
    const m = await db.one("select is_finance from public.members where id = $1", [U.mech]);
    expect(m.is_finance).toBe(true);
  });

  it("making someone inactive removes their access but keeps the member", async () => {
    await db.as(U.admin);
    await db.q("select public.admin_set_member_active($1, false)", [U.pt]);
    await db.as(U.pt);
    expect(await db.q("select * from public.requests")).toHaveLength(0);
    await db.as(U.admin);
    expect(await db.q("select id from public.members where id = $1", [U.pt])).toHaveLength(1);
  });

  it("the admin can't make themselves inactive", async () => {
    await db.as(U.admin);
    expect(await db.fails("select public.admin_set_member_active($1, false)", [U.admin])).toMatch(/Transfer admin first/);
  });

  it("members can never be deleted", async () => {
    await db.as(U.admin);
    expect(await db.fails("delete from public.members where id = $1", [U.pt])).toMatch(/permission denied/);
  });
});

describe("transferring admin", () => {
  it("moves the admin flag to the other member", async () => {
    await db.as(U.admin);
    await db.q("select public.transfer_admin($1)", [U.mech]);
    const rows = await db.q<{ id: string }>("select id from public.members where is_admin");
    expect(rows.map((r) => r.id)).toEqual([U.mech]);
  });

  it("only the admin can transfer it", async () => {
    await db.as(U.tp);
    expect(await db.fails("select public.transfer_admin($1)", [U.tp])).toMatch(/Only the admin/);
  });
});

describe("switching the sign-in email to the backup", () => {
  it("is allowed for the admin and for the person, not for anyone else", async () => {
    await db.as(U.mech);
    expect((await db.q("select * from public.prepare_switch_to_backup_email($1)", [U.mech]))[0].backup_email).toBe(
      "mechanical.backup@example.test",
    );
    await db.as(U.admin);
    expect(await db.q("select * from public.prepare_switch_to_backup_email($1)", [U.mech])).toHaveLength(1);
    await db.as(U.tp);
    expect(await db.fails("select * from public.prepare_switch_to_backup_email($1)", [U.mech])).toMatch(/Only the admin/);
  });

  it("needs a confirmed backup email", async () => {
    await db.asSystem();
    await db.q("update public.members set backup_email_confirmed_at = null where id = $1", [U.mech]);
    await db.as(U.mech);
    expect(await db.fails("select * from public.prepare_switch_to_backup_email($1)", [U.mech])).toMatch(/isn't confirmed/);
  });
});

describe("settings", () => {
  it("members change only their own display name, theme and tour flag", async () => {
    await db.as(U.mech);
    const before = await db.one("select full_name from public.members where id = $1", [U.mech]);
    await db.q("select public.update_my_display_name('  Mech   Lead ')");
    await db.q("select public.set_my_theme('dark')");
    await db.asSystem();
    await db.q("update public.members set tour_completed_at = null where id = $1", [U.mech]);
    await db.as(U.mech);
    await db.q("select public.complete_tour()");
    const m = await db.one(
      "select full_name, display_name, theme, tour_completed_at is not null as toured from public.members where id = $1",
      [U.mech],
    );
    // The full name stays as it was; only the display name changes.
    expect(m).toEqual({ full_name: before.full_name, display_name: "Mech Lead", theme: "dark", toured: true });
    const other = await db.one("select display_name, theme from public.members where id = $1", [U.pt]);
    expect(other).toEqual({ display_name: null, theme: "light" });
  });

  it("a blank display name goes back to the full name", async () => {
    await db.as(U.mech);
    await db.q("select public.update_my_display_name('  ')");
    const m = await db.one("select display_name from public.members where id = $1", [U.mech]);
    expect(m.display_name).toBeNull();
  });
});

describe("job titles", () => {
  it("only the admin sets them, and blank clears them", async () => {
    await db.as(U.tp);
    expect(await db.fails("select public.admin_set_member_title($1, 'Chassis Lead')", [U.pt])).toMatch(/Only the admin/);
    await db.as(U.admin);
    await db.q("select public.admin_set_member_title($1, '  Chassis Lead ')", [U.pt]);
    expect((await db.one<{ title: string | null }>("select title from public.members where id = $1", [U.pt])).title).toBe("Chassis Lead");
    await db.q("select public.admin_set_member_title($1, '')", [U.pt]);
    expect((await db.one<{ title: string | null }>("select title from public.members where id = $1", [U.pt])).title).toBeNull();
  });
});
