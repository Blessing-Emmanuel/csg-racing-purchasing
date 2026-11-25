"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { addAttachment, deleteDraftAndLeave, fetchRate, removeAttachment, saveDraft } from "./actions";
import { COUNTRIES, CURRENCIES, CURRENCY_LABEL, CURRENCY_SYMBOL, formatMoney, isCurrency } from "@/lib/fx";
import { logFullSponsorship, submitRequest } from "./submit-actions";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { calcTotals, sponsorSplit } from "@/lib/money";
import { formatDate, formatLeadTime, formatPence, parsePounds } from "@/lib/format";
import { orderBy, requestUrgency, URGENCY_CLASS, URGENCY_LABEL } from "@/lib/urgency";
import { ACCEPT, newItem, type DraftForm, type FormContext, type ItemForm } from "./draft";

/** What still needs filling in before the request can be submitted. */
function missingFields(f: DraftForm): string[] {
  const missing: string[] = [];
  if (!f.title.trim()) missing.push("a title");
  if (!f.department_id) missing.push("a department");
  if (!f.supplier_name.trim()) missing.push("a supplier");
  if (!f.ships_from.trim()) missing.push("the country it ships from");
  if (!f.purpose.trim()) missing.push("what it's for");
  f.items.forEach((it, i) => {
    const n = `item ${i + 1}`;
    if (!it.name.trim()) missing.push(`a name for ${n}`);
    if (!it.part_number.trim()) missing.push(`a part number for ${n}`);
    if (!/^\d+$/.test(it.quantity.trim()) || Number(it.quantity) < 1) missing.push(`a quantity of at least 1 for ${n}`);
    if (parsePounds(it.unit_price) === null) missing.push(`a unit price for ${n}`);
  });
  if (!f.shipping_included && parsePounds(f.shipping) === null) missing.push("the shipping cost");
  if (f.sponsorship === "partial" && parsePounds(f.sponsor_full_value) === null) missing.push("the full value before the discount");
  return missing;
}

// ------------------------------------------------------------------ component

export function RequestForm({
  initial,
  ctx,
  status,
  refCode,
  fromToBuy,
}: {
  initial: DraftForm;
  ctx: FormContext;
  status: string;
  refCode: string | null;
  fromToBuy: number;
}) {
  const [form, setForm] = useState<DraftForm>(initial);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  // Autosave plumbing: always save the latest form, one save at a time.
  const latest = useRef(form);
  const dirty = useRef(false);
  const saving = useRef<Promise<string | null> | null>(null);
  // What was last saved (or loaded), so unchanged forms aren't saved again.
  const lastSaved = useRef(JSON.stringify(initial));

  const set = <K extends keyof DraftForm>(key: K, value: DraftForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Picking a currency fetches today's rate (on the server) so the form can
  // show pounds. Saving stores the rate too.
  const [rateError, setRateError] = useState<string | null>(null);
  const changeCurrency = (value: string) => {
    if (!isCurrency(value)) return;
    // Orders from abroad usually have no UK VAT (it's charged with duty on
    // delivery instead), so other currencies switch to No VAT. It can be changed.
    setForm((f) => ({ ...f, currency: value, exchange_rate: value === "GBP" ? 1 : f.exchange_rate, no_vat: value !== "GBP" ? true : f.no_vat }));
    setRateError(null);
    if (value === "GBP") return;
    void fetchRate(value).then((fx) => {
      if (fx) setForm((f) => (f.currency === value ? { ...f, exchange_rate: fx.rate, rate_date: fx.date } : f));
      else setRateError("Couldn't get today's exchange rate. Check your connection and pick the currency again.");
    });
  };

  // Picking where it ships from sets the usual currency for that country, and
  // VAT: UK orders have VAT, orders from abroad usually don't.
  const changeCountry = (name: string) => {
    const country = COUNTRIES.find((c) => c.name === name);
    set("ships_from", name);
    if (!country || name === "Other") return;
    if (country.currency && country.currency !== form.currency) changeCurrency(country.currency);
    setForm((f) => ({ ...f, ships_from: name, no_vat: name !== "United Kingdom" }));
  };
  const setItem = (key: string, patch: Partial<ItemForm>) =>
    setForm((f) => ({ ...f, items: f.items.map((it) => (it.key === key ? { ...it, ...patch } : it)) }));

  /** Saves now. Returns the request id (null if saving failed). */
  const save = useCallback(async (): Promise<string | null> => {
    if (saving.current) await saving.current;
    const run = (async () => {
      dirty.current = false;
      const snapshot = latest.current;
      lastSaved.current = JSON.stringify(snapshot);
      const result = await saveDraft(snapshot);
      if (!result.ok) {
        setSaveError(result.error);
        return null;
      }
      setSaveError(null);
      setSavedAt(result.savedAt);
      setForm((f) => ({
        ...f,
        id: result.id,
        items: f.items.map((it) => (it.id ? it : { ...it, id: result.itemIds[it.key] ?? null })),
      }));
      const withIds = (f: DraftForm): DraftForm => ({
        ...f,
        id: result.id,
        items: f.items.map((it) => (it.id ? it : { ...it, id: result.itemIds[it.key] ?? null })),
      });
      latest.current = withIds(latest.current);
      lastSaved.current = JSON.stringify(withIds(snapshot));
      if (!snapshot.id) {
        // First save of a new request: give it a real address without reloading.
        window.history.replaceState(null, "", `/requests/${result.id}/edit`);
      }
      return result.id;
    })();
    saving.current = run;
    try {
      return await run;
    } finally {
      saving.current = null;
    }
  }, []);

  // Save a moment after the last change.
  useEffect(() => {
    latest.current = form;
    if (JSON.stringify(form) === lastSaved.current) return;
    dirty.current = true;
    const timer = setTimeout(() => {
      if (dirty.current) void save();
    }, 1200);
    return () => clearTimeout(timer);
  }, [form, save]);

  // ---------------------------------------------------------------- derived values

  const supplier = ctx.suppliers.find((s) => s.name.toLowerCase() === form.supplier_name.trim().toLowerCase()) ?? null;
  const department = ctx.departments.find((d) => d.id === form.department_id) ?? null;
  // Amounts are typed in the request's currency; everything totals in pounds.
  const foreign = form.currency !== "GBP";
  const symbol = CURRENCY_SYMBOL[form.currency];
  const toPence = (typed: string) => {
    const minor = parsePounds(typed);
    return minor === null ? null : Math.round(minor * form.exchange_rate);
  };
  const totals = calcTotals({
    items: form.items.map((it) => ({
      quantity: /^\d+$/.test(it.quantity.trim()) ? Number(it.quantity) : 0,
      unit_price_pence: toPence(it.unit_price),
    })),
    pricesIncludeVat: form.prices_include_vat,
    noVat: form.no_vat,
    shippingIncluded: form.shipping_included,
    shippingPence: toPence(form.shipping) ?? 0,
    vatRatePercent: ctx.vatRate,
  });
  const canUseSponsorMoney = !!supplier?.is_sponsor && supplier.sponsorLeft != null && supplier.sponsorLeft > 0;
  const split = form.sponsorship === "sponsor_money" && supplier ? sponsorSplit(totals.total, supplier.sponsorLeft ?? 0) : null;
  const budgetPart = form.sponsorship === "full" ? 0 : split ? split.budget : totals.total;
  const deptRemaining = form.department_id ? ctx.deptRemaining[form.department_id] : null;
  const ob = orderBy(form.needed_by || null, form.lead_time_days === "" ? null : Number(form.lead_time_days));
  const urgency = form.needed_by
    ? requestUrgency(
        { status: "draft", needed_by: form.needed_by, lead_time_days: ob ? Number(form.lead_time_days) : null, expected_arrival: form.expected_arrival || null },
        ctx.today,
        ctx.atRiskDays,
      )
    : null;
  const missing = missingFields(form);
  const isFull = form.sponsorship === "full";

  // Picking a sponsor fills in the sponsorship section.
  const onSupplierChange = (name: string) => {
    const match = ctx.suppliers.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    setForm((f) => {
      let sponsorship = f.sponsorship;
      if (match?.is_sponsor && f.sponsorship === "none") {
        if (match.default_sponsorship === "money" && (match.sponsorLeft ?? 0) > 0) sponsorship = "sponsor_money";
        if (match.default_sponsorship === "partial") sponsorship = "partial";
      }
      if (!match?.is_sponsor && f.sponsorship === "sponsor_money") sponsorship = "none";
      return { ...f, supplier_name: name, sponsorship };
    });
  };

  // ---------------------------------------------------------------- actions

  const onSubmit = () =>
    startTransition(async () => {
      setActionError(null);
      if (missing.length) {
        setShowMissing(true);
        return;
      }
      const id = await save();
      if (!id) return;
      const result = isFull ? await logFullSponsorship(id) : await submitRequest(id);
      if (result?.error) setActionError(result.error);
    });

  const onSaveNow = () => startTransition(async () => void (await save()));

  const onDelete = () => {
    if (!form.id) {
      router.push("/");
      return;
    }
    if (!window.confirm("Delete this draft? This can't be undone.")) return;
    startTransition(async () => {
      const result = await deleteDraftAndLeave(form.id!);
      if (result?.error) setActionError(result.error);
    });
  };

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    setActionError(null);
    try {
      const requestId = form.id ?? (await save());
      if (!requestId) return;
      const supabase = createBrowserSupabase();
      for (const file of list) {
        const safeName = file.name.replace(/[^\w.\-]+/g, "_");
        const path = `${requestId}/${crypto.randomUUID()}-${safeName}`;
        const { error } = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type });
        if (error) {
          setActionError(`Couldn't upload ${file.name}. Use a PDF, PNG, JPG or XLSX under 10 MB.`);
          continue;
        }
        const added = await addAttachment({ requestId, path, name: file.name, type: file.type, size: file.size });
        if (added.id) {
          const attachment = { id: added.id, file_name: file.name, storage_path: path };
          setForm((f) => ({ ...f, attachments: [...f.attachments, attachment] }));
        } else setActionError(added.error ?? "Couldn't attach the file.");
      }
    } finally {
      setUploading(false);
    }
  };

  // ---------------------------------------------------------------- render

  const statusLine = [
    status === "changes_requested" ? "Changes requested" : "Draft",
    savedAt ? `saved automatically at ${savedAt}` : form.id ? "saves automatically" : "saves automatically once you start typing",
    fromToBuy ? `${fromToBuy} item${fromToBuy === 1 ? "" : "s"} added from the to-buy wishlist` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="page-title">{refCode ? `Edit ${refCode}` : form.id ? "Edit draft" : "New request"}</h1>
          <p className="muted" aria-live="polite">
            {statusLine}
            {saveError && <span style={{ color: "var(--danger)" }}> · {saveError}</span>}
          </p>
        </div>
        <Link className="btn" href="/to-buy">
          Add from to-buy wishlist
        </Link>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <form
          className="flex min-w-0 flex-col gap-4"
          style={{ flex: "999 1 560px" }}
          aria-label="Purchase request"
          onSubmit={(e) => e.preventDefault()}
        >
          {/* ---------------- details */}
          <section className="card sec" aria-labelledby="s1" data-tour="request-details">
            <h2 id="s1">Request details</h2>
            <div className="grid-form">
              <div className="span2">
                <label className="lbl" htmlFor="title">
                  Title <span className="req">*</span>
                </label>
                <input id="title" className="inp" value={form.title} onChange={(e) => set("title", e.target.value)} />
              </div>
              <div>
                <label className="lbl" htmlFor="dept">
                  Department <span className="req">*</span>
                </label>
                <select id="dept" className="inp" value={form.department_id} onChange={(e) => set("department_id", e.target.value)}>
                  <option value="">Choose…</option>
                  {ctx.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="lbl" htmlFor="supplier">
                  Supplier <span className="req">*</span>
                </label>
                <input
                  id="supplier"
                  className="inp"
                  list="suppliers"
                  autoComplete="off"
                  value={form.supplier_name}
                  onChange={(e) => onSupplierChange(e.target.value)}
                />
                <datalist id="suppliers">
                  {ctx.suppliers.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
                <p className="hint">
                  Type to pick one used before, or add a new one. Suppliers marked as sponsors fill in the sponsorship section for you.
                </p>
              </div>
              <div>
                <label className="lbl" htmlFor="from">
                  Ships from <span className="req">*</span>
                </label>
                <select id="from" className="inp" value={form.ships_from} onChange={(e) => changeCountry(e.target.value)}>
                  <option value="">Pick a country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <p className="hint">Sets the currency and VAT for you. You can still change them below</p>
              </div>
              <div>
                <label className="lbl" htmlFor="by">
                  Requested by
                </label>
                <input id="by" className="inp" value={`${ctx.meName} (you)`} disabled />
              </div>
            </div>
          </section>

          {/* ---------------- items */}
          <section className="card sec" aria-labelledby="s2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="s2">Items</h2>
              <div className="flex items-center gap-2.5">
                <div className="seg" role="group" aria-label="How to fill in items">
                  <button type="button" className="on" aria-pressed="true">
                    Manual
                  </button>
                  <button type="button" disabled aria-pressed="false">
                    From link (coming later)
                  </button>
                </div>
                <span className="tip">
                  <button type="button" aria-label="About manual and link entry" aria-describedby="tip1">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="11" x2="12" y2="17" />
                      <line x1="12" y1="7" x2="12" y2="7.01" />
                    </svg>
                  </button>
                  <span className="tipbox" role="tooltip" id="tip1">
                    <strong>Manual:</strong> type the details yourself. Use this for quotes, sponsorship discounts and anything priced on request.
                    <br />
                    <strong>From link:</strong> paste a product link and the app tries to fill in the price for you. If it can&apos;t, you finish it manually. This is coming in a later version.
                  </span>
                </span>
              </div>
            </div>
            <p className="muted" style={{ fontSize: 14 }}>
              Manual entry: type the details yourself. Use it for quotes, sponsorship discounts and anything priced on request.
            </p>

            <div className="flex flex-wrap gap-5">
              <div className="flex flex-col gap-1.5" style={{ width: 200 }}>
                <label className="lbl" style={{ margin: 0 }} htmlFor="cur">
                  Currency
                </label>
                <select id="cur" className="inp" value={form.currency} onChange={(e) => changeCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {CURRENCY_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="lbl" style={{ margin: 0 }} id="vat-l">
                  Prices
                </span>
                <div className="seg" role="group" aria-labelledby="vat-l">
                  <button type="button" aria-pressed={!form.no_vat && form.prices_include_vat} onClick={() => setForm((f) => ({ ...f, no_vat: false, prices_include_vat: true }))}>
                    Include VAT
                  </button>
                  <button type="button" aria-pressed={!form.no_vat && !form.prices_include_vat} onClick={() => setForm((f) => ({ ...f, no_vat: false, prices_include_vat: false }))}>
                    Exclude VAT
                  </button>
                  <button type="button" aria-pressed={form.no_vat} onClick={() => setForm((f) => ({ ...f, no_vat: true }))}>
                    No VAT
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="lbl" style={{ margin: 0 }} id="ship-l">
                  Shipping and duty
                </span>
                <div className="seg" role="group" aria-labelledby="ship-l">
                  <button type="button" aria-pressed={form.shipping_included} onClick={() => set("shipping_included", true)}>
                    Included
                  </button>
                  <button type="button" aria-pressed={!form.shipping_included} onClick={() => set("shipping_included", false)}>
                    Not included
                  </button>
                </div>
              </div>
              {!form.shipping_included && (
                <div style={{ width: 180 }}>
                  <label className="lbl" htmlFor="shipcost">
                    Shipping and duty
                  </label>
                  <input id="shipcost" className="inp" inputMode="decimal" placeholder={symbol} value={form.shipping} onChange={(e) => set("shipping", e.target.value)} />
                </div>
              )}
            </div>
            {foreign && (
              <p className="note">
                {rateError ??
                  `Type prices in ${form.currency}. Totals are worked out in pounds at 1 ${form.currency} = £${form.exchange_rate.toFixed(4)} (today's European Central Bank rate). The rate is locked when you submit and updated when it's ordered. Orders from abroad usually have no UK VAT, so put any import VAT and duty in Shipping and duty.`}
              </p>
            )}

            {form.items.map((it, i) => {
              const qty = /^\d+$/.test(it.quantity.trim()) ? Number(it.quantity) : 0;
              const lineTyped = qty * (parsePounds(it.unit_price) ?? 0); // in the request's currency, minor units
              const lineTotal = foreign ? `${formatMoney(lineTyped / 100, form.currency)} ≈ ${formatPence(Math.round(lineTyped * form.exchange_rate))}` : formatPence(lineTyped);
              const p = `i${i}`;
              return (
                <div key={it.key} className="item-box">
                  <div className="flex items-center justify-between">
                    <span style={{ fontWeight: 600 }}>Item {i + 1}</span>
                    {form.items.length >= 2 && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: 36, color: "var(--danger)" }}
                        onClick={() => set("items", form.items.filter((x) => x.key !== it.key))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid-form">
                    <div className="span2">
                      <label className="lbl" htmlFor={`${p}n`}>
                        Item name <span className="req">*</span>
                      </label>
                      <input id={`${p}n`} className="inp" value={it.name} onChange={(e) => setItem(it.key, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor={`${p}p`}>
                        Part number <span className="req">*</span>
                      </label>
                      <input id={`${p}p`} className="inp" value={it.part_number} onChange={(e) => setItem(it.key, { part_number: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor={`${p}m`}>
                        Manufacturer
                      </label>
                      <input id={`${p}m`} className="inp" value={it.manufacturer} onChange={(e) => setItem(it.key, { manufacturer: e.target.value })} />
                    </div>
                    <div className="span2">
                      <label className="lbl" htmlFor={`${p}l`}>
                        Link
                      </label>
                      <input id={`${p}l`} className="inp" type="url" placeholder="https://" value={it.link} onChange={(e) => setItem(it.key, { link: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor={`${p}q`}>
                        Quantity <span className="req">*</span>
                      </label>
                      <input id={`${p}q`} className="inp" inputMode="numeric" value={it.quantity} onChange={(e) => setItem(it.key, { quantity: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor={`${p}u`}>
                        Unit price <span className="req">*</span>
                      </label>
                      <input id={`${p}u`} className="inp" inputMode="decimal" placeholder={symbol} value={it.unit_price} onChange={(e) => setItem(it.key, { unit_price: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor={`${p}t`}>
                        Line total
                      </label>
                      <input id={`${p}t`} className="inp" value={lineTotal} disabled />
                    </div>
                  </div>
                </div>
              );
            })}

            <button type="button" className="btn self-start" onClick={() => set("items", [...form.items, newItem()])}>
              + Add item
            </button>
            <p className="muted" style={{ fontSize: 13 }}>
              A request needs at least one item, so Remove only shows when there are two or more.
            </p>
          </section>

          {/* ---------------- dates */}
          <section className="card sec" aria-labelledby="s3">
            <h2 id="s3">Dates</h2>
            <div className="grid-form">
              <div>
                <label className="lbl" htmlFor="need">
                  Needed by <span className="opt">(optional)</span>
                </label>
                <input id="need" className="inp" type="date" value={form.needed_by} onChange={(e) => set("needed_by", e.target.value)} />
              </div>
              <div>
                <label className="lbl" htmlFor="lead">
                  Lead or manufacturing time, in days <span className="opt">(optional)</span>
                </label>
                <input id="lead" className="inp" inputMode="numeric" value={form.lead_time_days} onChange={(e) => set("lead_time_days", e.target.value)} />
              </div>
              <div>
                <label className="lbl" htmlFor="eta">
                  Expected arrival <span className="opt">(optional)</span>
                </label>
                <input id="eta" className="inp" type="date" value={form.expected_arrival} onChange={(e) => set("expected_arrival", e.target.value)} />
                <p className="hint">Anyone can update this later.</p>
              </div>
            </div>
            {ob && urgency && (
              <div className={`flex flex-wrap items-center gap-2.5 note ${urgency === "on_track" ? "" : "note-warn"}`}>
                <span className={URGENCY_CLASS[urgency]}>{URGENCY_LABEL[urgency]}</span>
                <span>
                  <strong>Order by {formatDate(ob)}.</strong> Needed by {formatDate(form.needed_by)}, minus {formatLeadTime(Number(form.lead_time_days))} lead time.
                </span>
              </div>
            )}
          </section>

          {/* ---------------- sponsorship */}
          <section className="card sec" aria-labelledby="s4">
            <h2 id="s4">Sponsorship</h2>
            <div role="radiogroup" aria-labelledby="s4">
              {(
                [
                  ["none", "None"],
                  ["partial", "Discount"],
                  ["full", "Free items"],
                  ["sponsor_money", "Pay with store credit"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="radio">
                  <input
                    type="radio"
                    name="sp"
                    checked={form.sponsorship === value}
                    disabled={value === "sponsor_money" && !canUseSponsorMoney && form.sponsorship !== value}
                    onChange={() => set("sponsorship", value)}
                  />
                  {label}
                </label>
              ))}
            </div>

            {(form.sponsorship === "partial" || form.sponsorship === "full") && (
              <>
                <div className="grid-form">
                  <div>
                    <label className="lbl" htmlFor="spn">
                      Sponsor <span className="req">*</span>
                    </label>
                    {/* Pick from the sponsors; it sets the supplier above too. */}
                    <select
                      id="spn"
                      className="inp"
                      value={supplier?.is_sponsor ? supplier.name : ""}
                      onChange={(e) => onSupplierChange(e.target.value)}
                    >
                      <option value="">Pick a sponsor</option>
                      {ctx.suppliers
                        .filter((s) => s.is_sponsor)
                        .map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  {form.sponsorship === "partial" ? (
                    <div>
                      <label className="lbl" htmlFor="spv">
                        Full value before the discount <span className="req">*</span>
                      </label>
                      <input id="spv" className="inp" inputMode="decimal" placeholder="£" value={form.sponsor_full_value} onChange={(e) => set("sponsor_full_value", e.target.value)} />
                    </div>
                  ) : (
                    <div>
                      <label className="lbl" htmlFor="spv">
                        Full value
                      </label>
                      <input id="spv" className="inp" value={formatPence(totals.total)} disabled />
                      <p className="hint">Enter the items at their normal price. This is the value recorded.</p>
                    </div>
                  )}
                  <div>
                    <label className="lbl" htmlFor="spp">
                      Team pays
                    </label>
                    <input id="spp" className="inp" value={isFull ? "£0.00" : formatPence(totals.total)} disabled />
                  </div>
                </div>
                <p className="muted" style={{ fontSize: 14 }}>
                  {isFull
                    ? "Free items skip approval and go straight to the Sponsorship log. The Operations Head is notified."
                    : `Enter the items at the discounted price the team pays. It still needs both approvals.${supplier?.default_discount_percent ? ` ${supplier.name}'s usual discount is ${supplier.default_discount_percent}%.` : ""}`}
                </p>
              </>
            )}

            {form.sponsorship === "sponsor_money" && supplier && (
              <div className="note flex flex-col gap-1">
                <span style={{ fontWeight: 600, fontSize: 15 }}>
                  {supplier.name} money: {formatPence(supplier.sponsorLeft ?? 0)} left
                </span>
                <span className="muted">
                  Only available when the supplier is {supplier.name}. The total comes out of their money, not the department budget. It still needs both approvals.
                </span>
              </div>
            )}
            {split?.isSplit && supplier && (
              <p role="alert" className="note note-warn">
                This costs {formatPence(totals.total)} but {supplier.name} only has {formatPence(split.sponsor)} left. {formatPence(split.sponsor)} will come from{" "}
                {supplier.name} money and {formatPence(split.budget)} from the {department?.name ?? "department"} budget.
              </p>
            )}
            {!canUseSponsorMoney && form.sponsorship !== "sponsor_money" && (
              <p className="muted" style={{ fontSize: 13 }}>
                Pay with store credit is only offered when the supplier is a sponsor with store credit left.
              </p>
            )}
          </section>

          {/* ---------------- reason */}
          <section className="card sec" aria-labelledby="s5">
            <h2 id="s5">Reason and notes</h2>
            <div>
              <label className="lbl" htmlFor="why">
                What is this for? <span className="req">*</span>
              </label>
              <textarea id="why" className="inp" value={form.purpose} onChange={(e) => set("purpose", e.target.value)} />
            </div>
            <div>
              <label className="lbl" htmlFor="notes">
                Extra notes <span className="opt">(optional)</span>
              </label>
              <textarea id="notes" className="inp" placeholder="Anything the approvers should know" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
          </section>

          {/* ---------------- attachments */}
          <section className="card sec" aria-labelledby="s6">
            <h2 id="s6">
              Attachments <span className="opt" style={{ fontSize: 15 }}>(optional)</span>
            </h2>
            <div
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void upload(e.dataTransfer.files);
              }}
            >
              <span style={{ fontWeight: 600 }}>Drop files here or</span>
              <label className="btn">
                {uploading ? "Uploading…" : "Choose files"}
                <input
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only-label"
                  disabled={uploading}
                  onChange={(e) => {
                    if (e.target.files) void upload(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <span className="muted" style={{ fontSize: 14 }}>
                Quotes, BOMs, screenshots. PDF, PNG, JPG, XLSX.
              </span>
            </div>
            {form.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {form.attachments.map((a) => (
                  <span key={a.id} className="file">
                    {a.file_name}
                    <button
                      type="button"
                      aria-label={`Remove ${a.file_name}`}
                      style={{ border: 0, background: "none", cursor: "pointer", fontSize: 17, color: "var(--muted)", minWidth: 24 }}
                      onClick={() =>
                        startTransition(async () => {
                          const r = await removeAttachment(a.id);
                          if (r?.error) setActionError(r.error);
                          else setForm((f) => ({ ...f, attachments: f.attachments.filter((x) => x.id !== a.id) }));
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>
        </form>

        {/* ---------------- summary */}
        <aside className="card flex flex-col gap-3.5" aria-labelledby="sum-h" style={{ flex: "1 1 300px", padding: 20, position: "sticky", top: 16 }}>
          <h2 id="sum-h" style={{ fontWeight: 600, fontSize: 17 }}>
            Summary
          </h2>
          <SummaryRow label={`Items (${form.items.length})${!form.no_vat && form.prices_include_vat ? " inc VAT" : ""}`} value={formatPence(totals.subtotal)} />
          <SummaryRow
            label={form.no_vat ? "VAT" : `VAT (${ctx.vatRate}%)${form.prices_include_vat ? " included" : ""}`}
            value={form.no_vat ? "None" : formatPence(totals.vat)}
          />
          <SummaryRow label="Shipping and duty" value={form.shipping_included ? "Included" : formatPence(totals.shipping)} />
          <div className="flex justify-between gap-3" style={{ paddingTop: 12, borderTop: "1px solid var(--border)", fontWeight: 700, fontSize: 17 }}>
            <span>Total{foreign ? " in pounds" : ""}</span>
            <span>{formatPence(totals.total)}</span>
          </div>
          {isFull && <SummaryRow label="Team pays" value="£0.00" />}
          {split && (
            <>
              <SummaryRow label="From store credit" value={formatPence(split.sponsor)} />
              <SummaryRow label="From department budget" value={formatPence(split.budget)} />
            </>
          )}
          {split && supplier && (
            // Paying with store credit: how much of this sponsor's credit is left.
            <div className="note flex flex-col gap-1">
              <span style={{ fontWeight: 600 }}>Remaining store credit from {supplier.name}</span>
              <span className="muted">
                {formatPence(supplier.sponsorLeft ?? 0)} left now · {formatPence((supplier.sponsorLeft ?? 0) - split.sponsor)} after this
              </span>
            </div>
          )}
          {department && (
            <div className="note flex flex-col gap-1">
              <span style={{ fontWeight: 600 }}>{deptRemaining == null ? "Remaining total budget" : `${department.name} budget`}</span>
              {deptRemaining == null ? (
                // No department budget: show the team's whole remaining budget instead.
                ctx.teamRemaining == null ? (
                  <span className="muted">No budget set</span>
                ) : (
                  <span className="muted">
                    {formatPence(ctx.teamRemaining)} left now · {formatPence(ctx.teamRemaining - budgetPart)} after this
                  </span>
                )
              ) : (
                <span className="muted">
                  {formatPence(deptRemaining)} left now · {formatPence(deptRemaining - budgetPart)} after this
                </span>
              )}
            </div>
          )}

          {showMissing && missing.length > 0 && (
            <div role="alert" className="note note-warn">
              Before submitting, add {missing.slice(0, 4).join(", ")}
              {missing.length > 4 ? ` and ${missing.length - 4} more` : ""}.
            </div>
          )}
          {actionError && (
            <p role="alert" className="note" style={{ background: "var(--rejected-bg)", color: "var(--rejected-fg)" }}>
              {actionError}
            </p>
          )}

          <button type="button" className="btn btn-primary" disabled={pending || uploading} onClick={onSubmit}>
            {isFull ? "Log as sponsored item" : status === "changes_requested" ? "Resubmit" : "Submit for approval"}
          </button>
          <button type="button" className="btn" disabled={pending} onClick={onSaveNow}>
            Save draft
          </button>
          {status === "draft" && (
            <button type="button" className="btn btn-danger" disabled={pending} onClick={onDelete}>
              Delete draft
            </button>
          )}
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
            {isFull
              ? "Free items don't need approval. They're logged on the Sponsorship page."
              : "Goes to Team Principal Approval first, then Supervisor Approval. Once submitted it can be cancelled, but not deleted."}
          </p>
        </aside>
      </div>
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="muted">{label}</span>
      <span>{value}</span>
    </div>
  );
}
