/**
 * Types and starting values for the request form. Kept out of the client
 * component so server pages can use them too.
 */

import type { Currency } from "@/lib/fx";

// ------------------------------------------------------------------ types

export type ItemForm = {
  key: string; // stable key for React, also used to match saved ids
  id: string | null;
  name: string;
  quantity: string;
  unit_price: string;
  part_number: string;
  manufacturer: string;
  link: string;
  shipped_from: string;
};

export type Sponsorship = "none" | "partial" | "full" | "sponsor_money";

/** The request as the form edits it. Amounts are text, as typed. */
export type DraftForm = {
  id: string | null;
  title: string;
  department_id: string;
  supplier_name: string;
  /** Country it ships from (required to submit). Copied to each item for the CCBOM. */
  ships_from: string;
  prices_include_vat: boolean;
  /** No UK VAT at all. Set automatically for other currencies. */
  no_vat: boolean;
  shipping_included: boolean;
  shipping: string;
  needed_by: string;
  lead_time_days: string;
  expected_arrival: string;
  purpose: string;
  notes: string;
  sponsorship: Sponsorship;
  sponsor_full_value: string;
  /** Prices and shipping are typed in this currency; totals are in pounds. */
  currency: Currency;
  /** Pounds for one unit of the currency (1 for pounds), and the rate's date. */
  exchange_rate: number;
  rate_date: string | null;
  items: ItemForm[];
  attachments: { id: string; file_name: string; storage_path: string }[];
};

export type FormContext = {
  departments: { id: string; name: string }[];
  suppliers: {
    id: string;
    name: string;
    is_sponsor: boolean;
    default_sponsorship: "none" | "money" | "partial";
    default_discount_percent: number | null;
    sponsorLeft: number | null;
  }[];
  deptRemaining: Record<string, number | null>;
  /** The team's whole remaining budget, for departments without their own. */
  teamRemaining: number | null;
  vatRate: number;
  atRiskDays: number;
  today: string;
  meName: string;
};

export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.xlsx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function newItem(): ItemForm {
  return {
    key: crypto.randomUUID(),
    id: null,
    name: "",
    quantity: "1",
    unit_price: "",
    part_number: "",
    manufacturer: "",
    link: "",
    shipped_from: "",
  };
}

export function emptyDraft(departmentId: string | null): DraftForm {
  return {
    id: null,
    title: "",
    department_id: departmentId ?? "",
    supplier_name: "",
    ships_from: "",
    prices_include_vat: false,
    no_vat: false,
    shipping_included: true,
    shipping: "",
    needed_by: "",
    lead_time_days: "",
    expected_arrival: "",
    purpose: "",
    notes: "",
    sponsorship: "none",
    sponsor_full_value: "",
    currency: "GBP",
    exchange_rate: 1,
    rate_date: null,
    items: [newItem()],
    attachments: [],
  };
}
