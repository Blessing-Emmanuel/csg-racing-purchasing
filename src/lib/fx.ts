/**
 * Currencies a request can be priced in, and today's exchange rate into
 * pounds.
 *
 * Rates come from Frankfurter (https://frankfurter.dev): a free service with
 * no account or key that publishes the European Central Bank's daily rates.
 * Only the currency code is sent. Rates change once a day, so each one is
 * cached for an hour.
 */

export const CURRENCIES = ["GBP", "EUR", "USD", "JPY", "CNY"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_LABEL: Record<Currency, string> = {
  GBP: "£ GBP (pounds)",
  EUR: "€ EUR (euros)",
  USD: "$ USD (US dollars)",
  JPY: "¥ JPY (yen)",
  CNY: "¥ CNY (yuan)",
};

export const CURRENCY_SYMBOL: Record<Currency, string> = { GBP: "£", EUR: "€", USD: "$", JPY: "¥", CNY: "¥" };

export function isCurrency(s: string): s is Currency {
  return (CURRENCIES as readonly string[]).includes(s);
}

/** An amount as typed, e.g. 40 in USD → "$40.00", 4000 in JPY → "¥4,000". */
export function formatMoney(amount: number, currency: Currency): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount);
}

export type Rate = { rate: number; date: string };

/**
 * Pounds for one unit of `currency`, e.g. USD → { rate: 0.76571, date: "2026-11-25" }.
 * Pounds are always 1. Returns null if the rate service can't be reached.
 */
export async function getRate(currency: Currency): Promise<Rate | null> {
  if (currency === "GBP") return { rate: 1, date: new Date().toISOString().slice(0, 10) };
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${currency}&symbols=GBP`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { date?: string; rates?: { GBP?: number } };
    const rate = data.rates?.GBP;
    return rate && rate > 0 && data.date ? { rate, date: data.date } : null;
  } catch {
    return null;
  }
}

/**
 * Countries a request can ship from, with the currency their prices are
 * usually in (null where it's a currency we don't offer, so the requester
 * picks). Picking a country sets the request's currency; it can be changed.
 */
export const COUNTRIES: { name: string; currency: Currency | null }[] = [
  { name: "United Kingdom", currency: "GBP" },
  { name: "Austria", currency: "EUR" },
  { name: "Belgium", currency: "EUR" },
  { name: "Canada", currency: null },
  { name: "China", currency: "CNY" },
  { name: "Czech Republic", currency: null },
  { name: "Denmark", currency: null },
  { name: "Finland", currency: "EUR" },
  { name: "France", currency: "EUR" },
  { name: "Germany", currency: "EUR" },
  { name: "Hong Kong", currency: null },
  { name: "India", currency: null },
  { name: "Ireland", currency: "EUR" },
  { name: "Italy", currency: "EUR" },
  { name: "Japan", currency: "JPY" },
  { name: "Netherlands", currency: "EUR" },
  { name: "Poland", currency: null },
  { name: "Portugal", currency: "EUR" },
  { name: "South Korea", currency: null },
  { name: "Spain", currency: "EUR" },
  { name: "Sweden", currency: null },
  { name: "Switzerland", currency: null },
  { name: "Taiwan", currency: null },
  { name: "United States", currency: "USD" },
  { name: "Other", currency: null },
];
