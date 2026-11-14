/**
 * Turns audit_log rows into readable sentences for the Admin page and the
 * CSV export. Named actions (from the transition functions) are already
 * sentences; row-level changes come from the generic trigger.
 */

export type AuditRow = {
  action: string;
  table_name: string;
  record_id: string | null;
  ref: string | null;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
};

const TABLE: Record<string, string> = {
  requests: "request",
  request_items: "request item",
  request_attachments: "attachment",
  reimbursement_claims: "claim",
  to_buy_items: "to-buy item",
  sponsored_items: "sponsored item",
  sponsor_funds: "sponsor money",
  delivery_proofs: "delivery photo",
  proof_overrides: "cap override",
  members: "member",
  invites: "invite",
  budgets: "budget",
  suppliers: "supplier",
  departments: "department",
  settings: "rules",
  seasons: "season",
  comments: "comment",
  reviews: "review",
  returns: "return",
};

function short(value: string | null): string {
  if (value == null || value === "") return "blank";
  return value.length > 60 ? `${value.slice(0, 57)}…` : value;
}

export function describeAudit(r: AuditRow): string {
  const thing = TABLE[r.table_name] ?? r.table_name;
  if (r.action === "insert") return `Added ${thing}`;
  if (r.action === "delete") return `Deleted ${thing}`;
  if (r.action === "update") return `Changed ${thing} ${r.field?.replace(/_/g, " ")}: ${short(r.old_value)} → ${short(r.new_value)}`;
  return r.action;
}

/** "Item" column: the reference if there is one, otherwise what kind of thing. */
export function auditItem(r: AuditRow): string {
  return r.ref ?? (TABLE[r.table_name] ? TABLE[r.table_name][0].toUpperCase() + TABLE[r.table_name].slice(1) : r.table_name);
}

/** One CSV field, quoted when needed. Also defuses spreadsheet formulas. */
export function csvField(value: string | null | undefined): string {
  let v = value ?? "";
  if (/^[=+\-@]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
