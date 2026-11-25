import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments } from "@/lib/settings";
import { getSeasonRequests } from "@/lib/requests";
import { formatDate, londonToday } from "@/lib/format";
import { calendarEvents, monthGrid, monthTitle, shiftMonth, type CalendarKind } from "@/lib/calendar";
import { PageHeader } from "@/components/ui";
import { AutoSubmit } from "@/components/AutoSubmit";
import { holidaysInMonth } from "@/lib/holidays";

export const metadata: Metadata = { title: "Calendar" };

const KEY: [CalendarKind, string][] = [
  ["order", "Order by"],
  ["need", "Needed by"],
  ["arrive", "Expected arrival"],
  ["proof", "Proof due"],
];

/** Month and List views. View, month and department are URL parameters, so every button is a plain link. */
export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const today = londonToday();
  const month = /^\d{4}-\d{2}$/.test(str("month")) ? str("month") : today.slice(0, 7);
  const view = str("view") === "list" ? "list" : "month";
  const dept = str("dept");

  const [season, departments] = await Promise.all([getSelectedSeason(), getDepartments()]);
  const requests = (await getSeasonRequests(season.id)).filter((r) => !dept || r.department_id === dept);
  const events = calendarEvents(requests, today);
  const monthEvents = events.filter((e) => e.date.startsWith(month));
  // Religious and cultural holidays, shown above a day's requests.
  const holidays = holidaysInMonth(month);

  const link = (changes: Record<string, string>) => {
    const p = new URLSearchParams({ view, month, ...(dept ? { dept } : {}), ...changes });
    return `/calendar?${p.toString()}`;
  };

  return (
    // The month view fills exactly one screen (see .cal-fit), so the page doesn't scroll.
    <div className={`flex flex-col gap-6 ${view === "month" ? "cal-fit" : ""}`}>
      <PageHeader title="Calendar">
        <div className="seg" role="group" aria-label="View">
          <Link href={link({ view: "month" })} className={view === "month" ? "on" : undefined} aria-current={view === "month" ? "page" : undefined}>
            Month
          </Link>
          <Link href={link({ view: "list" })} className={view === "list" ? "on" : undefined} aria-current={view === "list" ? "page" : undefined}>
            List
          </Link>
        </div>
        <form method="get" className="flex gap-2">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="month" value={month} />
          <label htmlFor="c-dept" className="sr-only-label">
            Department
          </label>
          <select id="c-dept" name="dept" className="inp" defaultValue={dept} style={{ width: 170 }}>
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <AutoSubmit />
        </form>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link className="btn" href={link({ month: shiftMonth(month, -1) })} aria-label="Previous month" style={{ width: 44, padding: 0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </Link>
          <h2 style={{ fontWeight: 600, fontSize: 21, minWidth: 170, textAlign: "center" }}>{monthTitle(month)}</h2>
          <Link className="btn" href={link({ month: shiftMonth(month, 1) })} aria-label="Next month" style={{ width: 44, padding: 0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </Link>
          <Link className="btn" href={link({ month: today.slice(0, 7) })}>
            Today
          </Link>
        </div>
        <div className="flex flex-wrap gap-3.5">
          {KEY.map(([kind, label]) => (
            <span key={kind} className="key">
              <span className={`cev cev-${kind}`} style={{ width: 14, height: 10, padding: 0 }} />
              {label}
            </span>
          ))}
          <span className="key">
            <span className="cev cev-holiday" style={{ width: 14, height: 10, padding: 0 }} />
            Holidays
          </span>
        </div>
      </div>

      {view === "month" ? (
        <div className="card cal-card" style={{ overflowX: "auto" }} data-tour="calendar">
          <div className="cal" style={{ minWidth: 760 }}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="dow">
                {d}
              </div>
            ))}
            {monthGrid(month).map((c) => {
              const dayEvents = events.filter((e) => e.date === c.date);
              return (
                <div key={c.date} className={`cell ${c.inMonth ? "" : "out"} ${c.date === today ? "today" : ""}`}>
                  <span className="num">
                    <span className="sr-only-label">{formatDate(c.date)}</span>
                    <span aria-hidden="true">{Number(c.date.slice(8))}</span>
                  </span>
                  {holidays
                    .filter((h) => h.date === c.date)
                    .map((h) => (
                      <span key={h.name} className="cev cev-holiday" title={h.name}>
                        {h.name}
                      </span>
                    ))}
                  {dayEvents.map((e, i) => (
                    <Link key={i} className={`cev cev-${e.kind}`} href={`/requests/${e.requestId}`} title={e.label}>
                      {e.label}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="card tblwrap" data-tour="calendar">
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>What</th>
              </tr>
            </thead>
            <tbody>
              {monthEvents.length === 0 && (
                <tr>
                  <td colSpan={2} className="muted">
                    Nothing in {monthTitle(month)}.
                  </td>
                </tr>
              )}
              {monthEvents.map((e, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap", fontWeight: e.date === today ? 700 : undefined }}>
                    {formatDate(e.date)}
                    {e.date === today ? " (today)" : ""}
                  </td>
                  <td>
                    <Link className={`cev cev-${e.kind}`} href={`/requests/${e.requestId}`} style={{ display: "inline-block", maxWidth: "100%" }}>
                      {e.label}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
