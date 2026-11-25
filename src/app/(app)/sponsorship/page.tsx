import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getSeasonRequests } from "@/lib/requests";
import { formatPence, formatShortDate, londonDay, plural, roleLabel } from "@/lib/format";
import { STATUS, type DisplayStatus } from "@/lib/status";
import { Notice, PageHeader } from "@/components/ui";
import { AcknowledgeButton, LogMoneyButton } from "./SponsorshipForms";

export const metadata: Metadata = { title: "Sponsorship" };

// Requests that have used their share of sponsor money.
const USED = ["approved", "ordered", "delivered", "return_requested"];

export default async function SponsorshipPage({ searchParams }: PageProps<"/sponsorship">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const type = str("type");
  const ack = str("ack");

  const season = await getSelectedSeason();
  const supabase = await createClient();
  const person = "full_name, role, department:departments(name)";
  const [{ data: suppliers }, { data: funds }, { data: items }, requests] = await Promise.all([
    supabase.from("suppliers").select("id, name").eq("is_sponsor", true).order("name"),
    supabase
      .from("sponsor_funds")
      .select(`*, supplier:suppliers(name), logger:members!sponsor_funds_logged_by_fkey(${person}), acker:members!sponsor_funds_acknowledged_by_fkey(full_name)`)
      .eq("season_id", season.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("sponsored_items")
      .select(`*, supplier:suppliers(name), department:departments(name), logger:members!sponsored_items_logged_by_fkey(${person}), request:requests(id, status, ref)`)
      .eq("season_id", season.id)
      .order("created_at", { ascending: false }),
    getSeasonRequests(season.id),
  ]);

  // ---------------------------------------------------------------- sponsor money cards
  const cards = (suppliers ?? [])
    .map((s) => {
      const given = (funds ?? []).filter((f) => f.supplier_id === s.id).reduce((n, f) => n + f.amount_pence, 0);
      const using = requests.filter((r) => r.sponsorship === "sponsor_money" && r.supplier_id === s.id && USED.includes(r.status));
      const spent = using.reduce((n, r) => n + r.sponsor_amount_pence, 0);
      return { ...s, given, spent, left: given - spent, uses: using.length };
    })
    .filter((c) => c.given > 0);

  // ---------------------------------------------------------------- summary cards
  const allItems = items ?? [];
  const valueReceived = allItems.reduce((n, i) => n + i.full_value_pence, 0);
  const savedByDiscounts = allItems.filter((i) => i.kind === "partial").reduce((n, i) => n + Math.max(0, i.full_value_pence - i.team_paid_pence), 0);
  const unacknowledged = allItems.filter((i) => !i.acknowledged_at).length + (funds ?? []).filter((f) => !f.acknowledged_at).length;

  const shownItems = allItems.filter(
    (i) => (!type || i.kind === type) && (!ack || (ack === "waiting" ? !i.acknowledged_at : !!i.acknowledged_at)),
  );
  const canAck = me.is_finance && !season.readOnly;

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
      <PageHeader
        title="Sponsorship"
        subtitle="Two kinds: money (credit that can only be spent with that sponsor) and items (parts given free or at a discount). Logging one doesn't need approval. The Operations Head is notified and acknowledges each one."
      >
        {!season.readOnly && (
          <>
            <LogMoneyButton sponsors={suppliers ?? []} />
            <Link className="btn btn-primary" href="/requests/new?sponsorship=full">
              Log sponsored items
            </Link>
          </>
        )}
      </PageHeader>
      <Notice text={str("notice") === "logged" ? "Sponsored item logged. The finance lead has been emailed." : null} />

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <div className="card flex flex-col gap-1.5" style={{ padding: 16 }}>
          <span className="kicker">Value received</span>
          <span style={{ fontWeight: 700, fontSize: 24 }}>{formatPence(valueReceived)}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            Full value of sponsored items this season
          </span>
        </div>
        <div className="card flex flex-col gap-1.5" style={{ padding: 16 }}>
          <span className="kicker">Saved by discounts</span>
          <span style={{ fontWeight: 700, fontSize: 24 }}>{formatPence(savedByDiscounts)}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            From partial sponsorship
          </span>
        </div>
        <div className="card flex flex-col gap-1.5" style={{ padding: 16, borderColor: "var(--primary)" }}>
          <span className="kicker">{me.is_finance ? "Waiting for you" : "Waiting for finance"}</span>
          <span style={{ fontWeight: 700, fontSize: 24 }}>{unacknowledged}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            Not acknowledged yet
          </span>
        </div>
      </div>

      <section aria-labelledby="cr-h" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="cr-h" className="section-title">
            Sponsor money
          </h2>
          <p className="muted" style={{ fontSize: 13, maxWidth: 760 }}>
            Counted in the season&apos;s budget, but each sponsor&apos;s money can only be used on orders from that sponsor. Requests pick it under
            Sponsorship when the supplier matches.
          </p>
        </div>
        {cards.length === 0 && <p className="card muted" style={{ padding: 18 }}>No sponsor money logged this season.</p>}
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
          {cards.map((c) => {
            const pct = c.given > 0 ? Math.min(100, Math.round((c.spent / c.given) * 100)) : 0;
            return (
              <div key={c.id} className="card flex flex-col gap-2.5" style={{ padding: 18 }}>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ fontWeight: 600, fontSize: 16 }}>{c.name}</span>
                  <span className="tag tag-part">Credit</span>
                </div>
                <div className="flex justify-between">
                  <span className="muted">Given</span>
                  <strong>{formatPence(c.given)}</strong>
                </div>
                <div className="flex overflow-hidden" style={{ height: 10, borderRadius: 5, background: "var(--bar-track)" }} role="img" aria-label={`About ${pct}% of ${c.name} money spent`}>
                  <div style={{ width: `${pct}%`, background: "var(--bar-spent)" }} />
                </div>
                <div className="flex justify-between" style={{ fontSize: 13 }}>
                  <span className="muted">{formatPence(c.spent)} spent</span>
                  <span style={{ fontWeight: 600 }}>{formatPence(c.left)} left</span>
                </div>
                <span className="muted" style={{ fontSize: 12 }}>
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
                    <td className="num">{formatPence(f.amount_pence)}</td>
                    <td>
                      {f.logger?.full_name}
                      <div className="sub">{f.logger ? roleLabel({ role: f.logger.role, department_name: f.logger.department?.name }) : ""}</div>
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
              <option value="">Full and partial</option>
              <option value="full">Full only</option>
              <option value="partial">Partial only</option>
            </select>
            <label htmlFor="s-ack" className="sr-only-label">
              Acknowledged
            </label>
            <select id="s-ack" name="ack" className="inp" defaultValue={ack} style={{ width: 190 }}>
              <option value="">All</option>
              <option value="waiting">Waiting for finance</option>
              <option value="done">Acknowledged</option>
            </select>
            <button type="submit" className="btn">
              Filter
            </button>
          </form>
        </div>
        <div className="card tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Item</th>
                <th>Sponsor</th>
                <th>Type</th>
                <th className="num">Full value</th>
                <th className="num">Team paid</th>
                <th>Logged by</th>
                <th>Finance</th>
              </tr>
            </thead>
            <tbody>
              {shownItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No sponsored items{type || ack ? " match these filters" : " this season"}.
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
                      <span className={`tag ${i.kind === "full" ? "tag-full" : "tag-part"}`}>{i.kind === "full" ? "Full" : "Partial"}</span>
                    </td>
                    <td className="num">{formatPence(i.full_value_pence)}</td>
                    <td className="num">{formatPence(i.team_paid_pence)}</td>
                    <td>
                      {i.logger?.full_name}
                      <div className="sub">{i.logger ? roleLabel({ role: i.logger.role, department_name: i.logger.department?.name }) : ""}</div>
                    </td>
                    <td>{financeCell(i, "item")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          Partly sponsored items still go through the normal request and approval flow for the part the team pays. They show up here too.
        </p>
      </section>
    </>
  );
}
