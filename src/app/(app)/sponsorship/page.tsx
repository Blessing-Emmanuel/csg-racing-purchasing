import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getSeasonRequests } from "@/lib/requests";
import { formatPence, formatShortDate, londonDay, plural, roleLabel } from "@/lib/format";
import { STATUS, type DisplayStatus } from "@/lib/status";
import { Notice, PageHeader, StatCard } from "@/components/ui";
import { AcknowledgeButton, AddSponsorButton, LogMoneyButton } from "./SponsorshipForms";
import { AutoSubmit } from "@/components/AutoSubmit";

export const metadata: Metadata = { title: "Sponsorship" };

// Requests that have used their share of sponsor money.
const USED = ["approved", "ordered", "delivered", "return_requested"];

export default async function SponsorshipPage({ searchParams }: PageProps<"/sponsorship">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const type = str("type");

  const season = await getSelectedSeason();
  const supabase = await createClient();
  const person = "full_name, role, title, department:departments(name)";
  const [{ data: suppliers }, { data: funds }, { data: items }, requests] = await Promise.all([
    supabase.from("suppliers").select("id, name").eq("is_sponsor", true).order("name"),
    supabase
      .from("sponsor_funds")
      .select(`*, supplier:suppliers(name), logger:members!sponsor_funds_logged_by_fkey(${person}), acker:members!sponsor_funds_acknowledged_by_fkey(full_name)`)
      .eq("season_id", season.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("sponsored_items")
      .select(`*, supplier:suppliers(name), department:departments(name), logger:members!sponsored_items_logged_by_fkey(${person}), request:requests(id, status, ref, request_items(quantity))`)
      .eq("season_id", season.id)
      .order("created_at", { ascending: false }),
    getSeasonRequests(season.id),
  ]);

  // ---------------------------------------------------------------- sponsor money cards
  const cards = (suppliers ?? [])
    .map((s) => {
      // Only store credit is tied to the sponsor; cash can be spent on anything.
      const given = (funds ?? []).filter((f) => f.supplier_id === s.id && f.kind === "credit").reduce((n, f) => n + f.amount_pence, 0);
      const using = requests.filter((r) => r.sponsorship === "sponsor_money" && r.supplier_id === s.id && USED.includes(r.status));
      const spent = using.reduce((n, r) => n + r.sponsor_amount_pence, 0);
      return { ...s, given, spent, left: given - spent, uses: using.length };
    })
    .filter((c) => c.given > 0);

  // ---------------------------------------------------------------- summary cards
  const allItems = items ?? [];
  // A partial sponsorship whose request was rejected or cancelled stays in
  // the list (with its status) but doesn't count towards the totals.
  const counted = allItems.filter((i) => !(i.request && ["rejected", "cancelled"].includes(i.request.status)));
  const valueReceived = counted.reduce((n, i) => n + i.full_value_pence, 0);
  const savedByDiscounts = counted.filter((i) => i.kind === "partial").reduce((n, i) => n + Math.max(0, i.full_value_pence - i.team_paid_pence), 0);
  const unacknowledged = allItems.filter((i) => !i.acknowledged_at).length + (funds ?? []).filter((f) => !f.acknowledged_at).length;

  const shownItems = allItems.filter(
    (i) => !type || i.kind === type,
  );
  const canAck = me.is_finance && !season.readOnly;

  // How many things a sponsored item covers: the logged item list for full
  // sponsorship, or the request's items for a partial one.
  const quantityOf = (i: (typeof allItems)[number]) => {
    const logged = Array.isArray(i.items) ? (i.items as { quantity?: number }[]) : [];
    const fromList = logged.reduce((n, it) => n + (Number(it.quantity) || 0), 0);
    const fromRequest = (i.request?.request_items ?? []).reduce((n, it) => n + it.quantity, 0);
    return fromList || fromRequest || null;
  };

  const financeCell = (row: { acknowledged_at: string | null; id: string }, kind: "funds" | "item") =>
    row.acknowledged_at ? (
      <span className="pill s-approved">Acknowledged {formatShortDate(londonDay(row.acknowledged_at))}</span>
    ) : canAck ? (
      <AcknowledgeButton kind={kind} id={row.id} />
    ) : (
      <span className="pill s-progress">Waiting for finance</span>
    );

  return (
    <>
      <PageHeader title="Sponsorship" />
      {/* Under the heading, one row: the logging buttons on the left, and on
          the right the number of sponsors next to "Add new sponsor". */}
      {!season.readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-4" data-tour="sponsorship-actions">
          <div className="flex flex-wrap gap-2">
            <LogMoneyButton sponsors={suppliers ?? []} />
            <Link className="btn btn-primary" href="/requests/new?sponsorship=full">
              Log free items
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <div className="sponsor-count sponsor-count-inline" aria-label={`${(suppliers ?? []).length} sponsors`}>
              <span className="sponsor-count-num">{(suppliers ?? []).length}</span>
              <span className="sponsor-count-label">{(suppliers ?? []).length === 1 ? "Sponsor" : "Sponsors"}</span>
            </div>
            <AddSponsorButton />
          </div>
        </div>
      )}
      <Notice text={str("notice") === "logged" ? "Sponsored item logged. The finance lead has been emailed." : null} />

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <StatCard label="Value received" value={formatPence(valueReceived)} info="How much our sponsored items are worth this season" />
        <StatCard label="Saved by discounts" value={formatPence(savedByDiscounts)} info="How much we saved through sponsor discounts" />
        <StatCard
          label={me.is_finance ? "Waiting for you" : "Waiting for finance"}
          value={unacknowledged}
          info="How many sponsorships finance hasn't acknowledged yet"
          highlight
        />
      </div>

      <section aria-labelledby="cr-h" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="cr-h" className="section-title">
            Sponsor money
          </h2>
          <p className="muted" style={{ fontSize: 14, maxWidth: 760 }}>
            Store credit can only be spent with that sponsor, but cash can be spent on anything
          </p>
        </div>
        {cards.length === 0 && (funds ?? []).length === 0 && <p className="card muted" style={{ padding: 18 }}>No sponsor money logged this season</p>}
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
          {cards.map((c) => {
            const pct = c.given > 0 ? Math.min(100, Math.round((c.spent / c.given) * 100)) : 0;
            return (
              <div key={c.id} className="card flex flex-col gap-2.5" style={{ padding: 18 }}>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ fontWeight: 600, fontSize: 17 }}>{c.name}</span>
                  <span className="tag tag-part">Store credit</span>
                </div>
                <div className="flex justify-between">
                  <span className="muted">Given</span>
                  <strong>{formatPence(c.given)}</strong>
                </div>
                <div className="flex overflow-hidden" style={{ height: 10, borderRadius: 5, background: "var(--bar-track)" }} role="img" aria-label={`About ${pct}% of ${c.name} money spent`}>
                  <div style={{ width: `${pct}%`, background: "var(--bar-spent)" }} />
                </div>
                <div className="flex justify-between" style={{ fontSize: 14 }}>
                  <span className="muted">{formatPence(c.spent)} spent</span>
                  <span style={{ fontWeight: 600 }}>{formatPence(c.left)} left</span>
                </div>
                <span className="muted" style={{ fontSize: 13 }}>
                  Only for orders from {c.name} · {plural(c.uses, "request")} used it
                </span>
              </div>
            );
          })}
        </div>

        {(funds ?? []).length > 0 && (
          <div className="card tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Logged</th>
                  <th>Sponsor</th>
                  <th>Type</th>
                  <th className="num">Amount</th>
                  <th>Logged by</th>
                  <th>Finance</th>
                </tr>
              </thead>
              <tbody>
                {(funds ?? []).map((f) => (
                  <tr key={f.id}>
                    <td style={{ fontWeight: 600 }}>
                      {f.ref}
                      <div className="sub">
                        {formatShortDate(londonDay(f.created_at))}
                        {f.notes ? ` · ${f.notes}` : ""}
                      </div>
                    </td>
                    <td>{f.supplier?.name}</td>
                    <td>
                      <span className={`tag ${f.kind === "cash" ? "tag-full" : "tag-part"}`}>{f.kind === "cash" ? "Cash" : "Store credit"}</span>
                    </td>
                    <td className="num">{formatPence(f.amount_pence)}</td>
                    <td>
                      {f.logger?.full_name}
                      <div className="sub">{f.logger ? roleLabel({ role: f.logger.role, department_name: f.logger.department?.name, title: f.logger.title }) : ""}</div>
                    </td>
                    <td>{financeCell(f, "funds")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="log-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="log-h" className="section-title">
            Sponsored items
          </h2>
          <form method="get" className="flex flex-wrap gap-2">
            <label htmlFor="s-type" className="sr-only-label">
              Type
            </label>
            <select id="s-type" name="type" className="inp" defaultValue={type} style={{ width: 160 }}>
              <option value="">All</option>
              <option value="full">Free items</option>
              <option value="partial">Discount</option>
            </select>
            <AutoSubmit />
          </form>
        </div>
        <div className="card tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Item</th>
                <th>Sponsor</th>
                <th>Type</th>
                <th className="num">Quantity</th>
                <th className="num">Full value</th>
                <th className="num">Team paid</th>
                <th>Logged by</th>
                <th>Finance</th>
              </tr>
            </thead>
            <tbody>
              {shownItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">
                    No sponsored items{type ? " match this filter" : " this season"}.
                  </td>
                </tr>
              )}
              {shownItems.map((i) => {
                const st = i.request ? STATUS[i.request.status as DisplayStatus] : null;
                return (
                  <tr key={i.id}>
                    <td style={{ fontWeight: 600 }}>
                      {i.request ? (
                        <Link className="rowlink" href={`/requests/${i.request.id}`}>
                          {i.title}
                        </Link>
                      ) : (
                        i.title
                      )}
                      <div className="sub">
                        {i.ref} · {i.department?.name}
                        {i.request && ` · request ${i.request.ref}`}
                      </div>
                      {st && (
                        <span className={st.pill} style={{ marginTop: 4 }}>
                          {st.label}
                        </span>
                      )}
                    </td>
                    <td>{i.supplier?.name}</td>
                    <td>
                      <span className={`tag ${i.kind === "full" ? "tag-full" : "tag-part"}`}>{i.kind === "full" ? "Free items" : "Discount"}</span>
                    </td>
                    <td className="num">{quantityOf(i) ?? "—"}</td>
                    <td className="num">{formatPence(i.full_value_pence)}</td>
                    <td className="num">{formatPence(i.team_paid_pence)}</td>
                    <td>
                      {i.logger?.full_name}
                      <div className="sub">{i.logger ? roleLabel({ role: i.logger.role, department_name: i.logger.department?.name, title: i.logger.title }) : ""}</div>
                    </td>
                    <td>{financeCell(i, "item")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 14 }}>
          For discounted items, submit a normal request for the discounted price.
        </p>
      </section>
    </>
  );
}
