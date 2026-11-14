/**
 * Calendar events (spec §12) from active requests:
 *   order by (outlined)      not ordered yet, needed by − lead time
 *   needed by (purple)
 *   expected arrival (blue)  ordered, arrival still to come
 *   proof due (amber)        ordered, arrival date passed, no confirmed proof
 */
import { addDays } from "@/lib/format";

export type CalendarKind = "order" | "need" | "arrive" | "proof";

export type CalendarEvent = { date: string; kind: CalendarKind; label: string; requestId: string };

export const KIND_LABEL: Record<CalendarKind, string> = {
  order: "Order by",
  need: "Needed",
  arrive: "Arrives",
  proof: "Proof due",
};

type Input = {
  id: string;
  title: string;
  status: string;
  needed_by: string | null;
  order_by: string | null;
  expected_arrival: string | null;
};

const NOT_ORDERED = ["submitted", "awaiting_supervisor", "changes_requested", "approved"];
const OPEN = [...NOT_ORDERED, "ordered", "return_requested"];

export function calendarEvents(requests: Input[], today: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const r of requests) {
    if (!OPEN.includes(r.status)) continue;
    const add = (date: string | null, kind: CalendarKind) => {
      if (date) events.push({ date, kind, label: `${KIND_LABEL[kind]}: ${r.title}`, requestId: r.id });
    };
    if (NOT_ORDERED.includes(r.status)) add(r.order_by, "order");
    add(r.needed_by, "need");
    if (r.status === "ordered" && r.expected_arrival) add(r.expected_arrival, r.expected_arrival < today ? "proof" : "arrive");
    else if (NOT_ORDERED.includes(r.status)) add(r.expected_arrival, "arrive");
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}

/** The 6 × 7 grid of days for a month view, Monday first. `month` is "YYYY-MM". */
export function monthGrid(month: string): { date: string; inMonth: boolean }[] {
  const first = `${month}-01`;
  // getUTCDay: 0 = Sunday. Shift so Monday = 0.
  const weekday = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(first, -weekday);
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const date = addDays(start, i);
    cells.push({ date, inMonth: date.startsWith(month) });
  }
  // Drop a final week that's entirely next month.
  return cells.slice(35).every((c) => !c.inMonth) ? cells.slice(0, 35) : cells;
}

/** "2026-11" ± n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function monthTitle(month: string): string {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
}
