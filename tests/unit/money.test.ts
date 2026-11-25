import { describe, expect, it } from "vitest";
import { calcTotals, claimsAsMoney, remaining, sponsorSplit, summariseMoney, type MoneyRequest } from "@/lib/money";

describe("calcTotals", () => {
  it("adds VAT on top when prices exclude it (the wireframe example)", () => {
    const t = calcTotals({
      items: [
        { quantity: 6, unit_price_pence: 285 },
        { quantity: 1, unit_price_pence: 1450 },
      ],
      pricesIncludeVat: false,
      shippingIncluded: false,
      shippingPence: 495,
      vatRatePercent: 20,
    });
    expect(t).toEqual({ subtotal: 3160, vat: 632, shipping: 495, total: 4287 });
  });

  it("works VAT backwards when prices include it", () => {
    const t = calcTotals({
      items: [{ quantity: 1, unit_price_pence: 12000 }],
      pricesIncludeVat: true,
      shippingIncluded: true,
      shippingPence: 999,
      vatRatePercent: 20,
    });
    expect(t).toEqual({ subtotal: 12000, vat: 2000, shipping: 0, total: 12000 });
  });

  it("adds no VAT when the request has none", () => {
    expect(
      calcTotals({
        items: [{ quantity: 2, unit_price_pence: 5000 }],
        pricesIncludeVat: false,
        noVat: true,
        shippingIncluded: false,
        shippingPence: 1500,
        vatRatePercent: 20,
      }),
    ).toEqual({ subtotal: 10000, vat: 0, shipping: 1500, total: 11500 });
  });

  it("treats a blank price as zero", () => {
    expect(
      calcTotals({ items: [{ quantity: 3, unit_price_pence: null }], pricesIncludeVat: false, shippingIncluded: true, shippingPence: 0, vatRatePercent: 20 })
        .total,
    ).toBe(0);
  });
});

describe("sponsorSplit", () => {
  it("uses sponsor money first and the budget for the rest", () => {
    expect(sponsorSplit(10000, 4000)).toEqual({ sponsor: 4000, budget: 6000, isSplit: true });
    expect(sponsorSplit(3000, 4000)).toEqual({ sponsor: 3000, budget: 0, isSplit: false });
    expect(sponsorSplit(3000, -50)).toEqual({ sponsor: 0, budget: 3000, isSplit: true });
  });
});

describe("summariseMoney", () => {
  const E = "elec";
  const M = "mech";
  const r = (status: string, dept: string, total: number, budgetPart = total, refund: number | null = null): MoneyRequest => ({
    status,
    department_id: dept,
    total_pence: total,
    budget_amount_pence: budgetPart,
    refund_pence: refund,
  });
  const requests = [
    r("ordered", E, 1000),
    r("delivered", E, 2000, 500), // £15 of it came from sponsor money
    r("returned", E, 800, 800, 300),
    r("approved", E, 400),
    r("submitted", E, 100),
    r("changes_requested", M, 50),
    r("rejected", E, 9999),
    r("cancelled", E, 9999),
    r("draft", E, 9999),
  ];

  it("counts the whole cost across all departments, with sponsor money in the budget", () => {
    const m = summariseMoney(requests, { departmentId: null, departmentBudget: null, allBudgets: 10000, sponsorMoney: 2000 });
    expect(m).toEqual({ budget: 12000, spent: 1000 + 2000 + 500, committed: 400, pending: 150 });
    expect(remaining(m)).toBe(12000 - 3500);
  });

  it("counts only the budget part for a department", () => {
    const m = summariseMoney(requests, { departmentId: E, departmentBudget: 5000, allBudgets: 0, sponsorMoney: 0 });
    expect(m).toEqual({ budget: 5000, spent: 1000 + 500 + 500, committed: 400, pending: 100 });
  });

  it("has no remaining figure without a budget", () => {
    const m = summariseMoney(requests, { departmentId: M, departmentBudget: null, allBudgets: 0, sponsorMoney: 0 });
    expect(remaining(m)).toBeNull();
  });
});

describe("claimsAsMoney", () => {
  const claim = (status: string, extra: Partial<{ receipt_path: string | null; price_includes_vat: boolean }> = {}) => ({
    status,
    department_id: "d",
    price_pence: 1000,
    price_includes_vat: true,
    receipt_path: "x.pdf",
    ...extra,
  });

  it("counts bought or paid claims as spent and 'approved to buy' as approved", () => {
    const rows = claimsAsMoney(
      [claim("paid"), claim("approved"), claim("approved", { receipt_path: null }), claim("submitted"), claim("draft"), claim("rejected")],
      20,
    );
    expect(rows.map((r) => r.status)).toEqual(["delivered", "delivered", "approved", "submitted"]);
  });

  it("adds VAT to prices entered without it", () => {
    expect(claimsAsMoney([claim("paid", { price_includes_vat: false })], 20)[0].total_pence).toBe(1200);
  });

  it("never changes the budget, only spent", () => {
    const m = summariseMoney(claimsAsMoney([claim("paid")], 20), { departmentId: null, departmentBudget: null, allBudgets: 5000, sponsorMoney: 0 });
    expect(m.budget).toBe(5000);
    expect(m.spent).toBe(1000);
    expect(remaining(m)).toBe(4000);
  });
});
