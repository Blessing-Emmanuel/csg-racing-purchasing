/**
 * Money calculations shared by the request form, the dashboard and the
 * sponsorship page. All amounts are whole pence.
 *
 * The database calculates request totals itself (trigger
 * calc_request_totals); calcTotals here uses the same formula so the form can
 * show totals before saving. tests/db check the two agree.
 */

export type TotalsInput = {
  items: { quantity: number; unit_price_pence: number | null }[];
  pricesIncludeVat: boolean;
  /** No UK VAT at all (VAT-free or most orders from abroad). */
  noVat?: boolean;
  shippingIncluded: boolean;
  shippingPence: number;
  vatRatePercent: number;
};

export type Totals = { subtotal: number; vat: number; shipping: number; total: number };

export function calcTotals(t: TotalsInput): Totals {
  const subtotal = t.items.reduce((sum, i) => sum + i.quantity * (i.unit_price_pence ?? 0), 0);
  const shipping = t.shippingIncluded ? 0 : t.shippingPence;
  // VAT: worked backwards when prices already include it, otherwise added on top.
  if (t.noVat) return { subtotal, vat: 0, shipping, total: subtotal + shipping };
  const vat = t.pricesIncludeVat
    ? Math.round((subtotal * t.vatRatePercent) / (100 + t.vatRatePercent))
    : Math.round((subtotal * t.vatRatePercent) / 100);
  const total = t.pricesIncludeVat ? subtotal + shipping : subtotal + vat + shipping;
  return { subtotal, vat, shipping, total };
}

/**
 * Splits a cost paid with sponsor money: the sponsor covers what it has
 * left, the department budget covers the rest.
 */
export function sponsorSplit(total: number, sponsorLeft: number) {
  const sponsor = Math.max(0, Math.min(total, sponsorLeft));
  return { sponsor, budget: total - sponsor, isSplit: total > sponsor };
}

// ------------------------------------------------------------------ budgets

/** The fields of a request that matter for money. */
export type MoneyRequest = {
  status: string;
  department_id: string | null;
  total_pence: number;
  budget_amount_pence: number;
  refund_pence: number | null;
};

/** The fields of a reimbursement claim that matter for money. */
export type MoneyClaim = {
  status: string;
  department_id: string | null;
  price_pence: number | null;
  price_includes_vat: boolean;
  receipt_path: string | null;
};

/**
 * Reimbursement claims in the same shape as requests, so they count in the
 * money figures. Someone paid with their own money, so the team owes it:
 *   approved and bought (proof of payment added), or paid → spent
 *   approved to buy (not bought yet)                     → approved
 *   waiting for approval                                  → pending
 * Drafts and rejected claims don't count. Prices entered without VAT have it
 * added at the current rate.
 */
export function claimsAsMoney(claims: MoneyClaim[], vatRatePercent: number): MoneyRequest[] {
  return claims.flatMap((c) => {
    const price = c.price_pence ?? 0;
    const total = c.price_includes_vat ? price : Math.round((price * (100 + vatRatePercent)) / 100);
    const status =
      c.status === "paid" || (c.status === "approved" && c.receipt_path)
        ? "delivered"
        : c.status === "approved"
          ? "approved"
          : ["submitted", "awaiting_supervisor", "changes_requested"].includes(c.status)
            ? "submitted"
            : null;
    if (!status) return [];
    return [{ status, department_id: c.department_id, total_pence: total, budget_amount_pence: total, refund_pence: null }];
  });
}

const SPENT = new Set(["ordered", "delivered", "return_requested", "returned"]);
const COMMITTED = new Set(["approved"]);
const PENDING = new Set(["submitted", "awaiting_supervisor", "changes_requested"]);

export type MoneySummary = { budget: number | null; spent: number; committed: number; pending: number };

/**
 * Budget, spent, committed and pending (spec §9).
 *
 * For one department, only the department-budget part of each request
 * counts (sponsor money is separate), and the budget is the department's.
 * For all departments, the whole cost counts and the budget includes sponsor
 * money. Returned requests count what was spent minus the refund.
 */
export function summariseMoney(
  requests: MoneyRequest[],
  opts: { departmentId: string | null; departmentBudget: number | null; allBudgets: number; sponsorMoney: number },
): MoneySummary {
  const forDept = opts.departmentId !== null;
  const rows = forDept ? requests.filter((r) => r.department_id === opts.departmentId) : requests;
  const amount = (r: MoneyRequest) => (forDept ? r.budget_amount_pence : r.total_pence);

  let spent = 0;
  let committed = 0;
  let pending = 0;
  for (const r of rows) {
    if (SPENT.has(r.status)) {
      const refund = r.status === "returned" ? (r.refund_pence ?? 0) : 0;
      spent += Math.max(0, amount(r) - refund);
    } else if (COMMITTED.has(r.status)) committed += amount(r);
    else if (PENDING.has(r.status)) pending += amount(r);
  }
  const budget = forDept ? opts.departmentBudget : opts.allBudgets + opts.sponsorMoney;
  return { budget, spent, committed, pending };
}

/**
 * Current balance = budget − spent. Only money actually spent (ordered or
 * delivered) comes off; approved requests don't until they're bought.
 * Null when there's no budget.
 */
export function remaining(m: MoneySummary): number | null {
  return m.budget == null ? null : m.budget - m.spent;
}
