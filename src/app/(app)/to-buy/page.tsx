import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments, getMembers, getSettings } from "@/lib/settings";
import { formatShortDate, londonDay, londonToday, roleLabel } from "@/lib/format";
import { orderBy, orderByBadge } from "@/lib/urgency";
import { PageHeader } from "@/components/ui";
import { AddItemForm } from "./AddItemForm";
import { ToBuyTable, type ToBuyRow } from "./ToBuyTable";
import { AutoSubmit } from "@/components/AutoSubmit";

export const metadata: Metadata = { title: "To-buy wishlist" };

export default async function ToBuyPage({ searchParams }: PageProps<"/to-buy">) {
  const me = await requireMember();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const dept = typeof params.dept === "string" ? params.dept : "";
  const by = typeof params.by === "string" ? params.by : "";

  const [season, departments, members, settings] = await Promise.all([
    getSelectedSeason(),
    getDepartments(),
    getMembers(),
    getSettings(),
  ]);

  const supabase = await createClient();
  const { data } = await supabase
    .from("to_buy_items")
    .select(
      "*, department:departments(name), adder:members!to_buy_items_added_by_fkey(full_name, role, department:departments(name)), request:requests(id, status, ref)",
    )
    .eq("season_id", season.id)
    .order("created_at", { ascending: false });

  const today = londonToday();
  // Still on the list: not in a request, or only in a draft one.
  const onList = (data ?? []).filter((i) => !i.request || i.request.status === "draft");
  const filtered = onList.filter(
    (i) =>
      (!q || `${i.name} ${i.part_number} ${i.manufacturer}`.toLowerCase().includes(q)) &&
      (!dept || i.department_id === dept) &&
      (!by || (by === "me" ? i.added_by === me.id : i.added_by === by)),
  );

  const rows: ToBuyRow[] = filtered.map((i) => {
    const ob = orderBy(i.needed_by, i.lead_time_days);
    const tags = [i.link && "Link", i.quantity && "Qty", i.unit_price_pence != null && "Price", i.needed_by && "Needed by"].filter(
      (t): t is string => !!t,
    );
    return {
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      department: i.department?.name ?? "",
      addedByName: i.adder?.full_name ?? "",
      addedByRole: i.adder ? roleLabel({ role: i.adder.role, department_name: i.adder.department?.name }) : "",
      tags,
      orderBy: ob ? formatShortDate(ob) : null,
      orderByClass: orderByBadge(ob, today, settings.at_risk_days),
      added: formatShortDate(londonDay(i.created_at)),
      draft: i.request ? { id: i.request.id, ref: i.request.ref } : null,
    };
  });

  const people = members.filter((m) => m.auth_user_id && m.id !== me.id);

  return (
    <>
      <PageHeader
        title="To-buy wishlist"
        subtitle="Shared by everyone. Add something with just a name and department, then fill in the rest when you turn it into a request."
      />

      {!season.readOnly && <AddItemForm departments={departments} defaultDepartmentId={me.department_id} />}

      <section aria-labelledby="list-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="list-h" className="section-title">
            {rows.length === 1 ? "1 item" : `${rows.length} items`}
          </h2>
          {/* Filters are a plain GET form, so they live in the URL. */}
          <form className="flex flex-wrap gap-2" method="get">
            <label htmlFor="f-search" className="sr-only-label">Search</label>
            <input id="f-search" name="q" className="inp" placeholder="Search items" defaultValue={q} style={{ width: 220 }} />
            <label htmlFor="f-dept" className="sr-only-label">Department</label>
            <select id="f-dept" name="dept" className="inp" defaultValue={dept} style={{ width: 170 }}>
              <option value="">All</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <label htmlFor="f-person" className="sr-only-label">Added by</label>
            <select id="f-person" name="by" className="inp" defaultValue={by} style={{ width: 200 }}>
              <option value="">Anyone</option>
              <option value="me">Me</option>
              {people.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({roleLabel(m)})
                </option>
              ))}
            </select>
            <button type="submit" className="btn">Search</button>
            <AutoSubmit />
          </form>
        </div>

        <ToBuyTable rows={rows} readOnly={season.readOnly} canDeleteAny={me.is_team_principal || me.is_admin} />
        <p className="muted" style={{ fontSize: 13 }}>
          Submitting a request takes its items off this list. Cancelled requests can be added back.
        </p>
      </section>
    </>
  );
}
