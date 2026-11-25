import Link from "next/link";
import type { RequestRow } from "@/lib/requests";
import { formatPence, formatShortDate } from "@/lib/format";
import { requestUrgency, URGENCY_CLASS, URGENCY_LABEL } from "@/lib/urgency";
import { STATUS, type DisplayStatus } from "@/lib/status";

/** The date column: what matters next for this request. */
function keyDateCell(r: RequestRow) {
  const sub = (text: string) => <div className="sub">{text}</div>;
  if (r.status === "ordered" && r.expected_arrival) {
    const arrived = r.display_status === "awaiting_proof";
    return (
      <>
        {arrived ? "Arrived" : "Arrives"} {formatShortDate(r.expected_arrival)}
        {r.needed_by && sub(`Needed ${formatShortDate(r.needed_by)}`)}
      </>
    );
  }
  if (r.order_by && ["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved"].includes(r.status))
    return <>Order by {formatShortDate(r.order_by)}</>;
  if (r.needed_by) return <>Needed {formatShortDate(r.needed_by)}</>;
  return <span className="muted">—</span>;
}

/**
 * The table of active requests, used on the dashboard (the most urgent few)
 * and on the Active requests page (all of them). Rows should already be
 * sorted by urgency.
 */
export function ActiveRequestsTable({
  rows,
  today,
  atRiskDays,
  emptyText,
}: {
  rows: RequestRow[];
  today: string;
  atRiskDays: number;
  emptyText: string;
}) {
  return (
    <div className="card tblwrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Urgency</th>
            <th>Request</th>
            <th>Department</th>
            <th>Requested by</th>
            <th className="num">Total</th>
            <th>Key date</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((r) => {
            const u = requestUrgency(r, today, atRiskDays);
            const st = STATUS[r.display_status as DisplayStatus];
            return (
              <tr key={r.id}>
                <td>
                  <span className={URGENCY_CLASS[u]}>{URGENCY_LABEL[u]}</span>
                </td>
                <td>
                  <Link className="rowlink" href={`/requests/${r.id}`}>
                    {r.title}
                  </Link>
                  <div className="sub">
                    {r.ref} · {r.supplier_name}
                  </div>
                </td>
                <td>{r.department_name}</td>
                <td>
                  {r.requester_name}
                  <div className="sub">{r.requester_role_label}</div>
                </td>
                <td className="num">{formatPence(r.total_pence)}</td>
                <td>{keyDateCell(r)}</td>
                <td>
                  <span className={st.pill}>{st.label}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
