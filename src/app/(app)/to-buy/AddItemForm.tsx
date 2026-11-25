"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addToBuyItem } from "./actions";
import { FormMessage, SubmitButton } from "@/components/forms";

/** "What needs buying?" + department, with optional extra details behind a toggle. */
export function AddItemForm({ departments, defaultDepartmentId }: { departments: { id: string; name: string }[]; defaultDepartmentId?: string | null }) {
  const [state, action] = useActionState(addToBuyItem, undefined);
  const [more, setMore] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Clear the form after a successful add, keeping the department.
  useEffect(() => {
    if (state?.message) {
      const dept = (formRef.current?.elements.namedItem("department_id") as HTMLSelectElement | null)?.value;
      formRef.current?.reset();
      if (dept) (formRef.current?.elements.namedItem("department_id") as HTMLSelectElement).value = dept;
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="card flex flex-col gap-3" style={{ padding: 20 }} aria-label="Add to the to-buy wishlist" data-tour="to-buy-add">
      <FormMessage state={state} />
      <div className="flex flex-wrap items-end gap-3">
        <div style={{ flex: "3 1 320px" }}>
          <label className="lbl" htmlFor="add-name">
            What needs buying?
          </label>
          <input id="add-name" name="name" className="inp" placeholder="e.g. Heat shrink kit" required />
        </div>
        <div style={{ flex: "1 1 200px" }}>
          <label className="lbl" htmlFor="add-dept">
            Department
          </label>
          <select id="add-dept" name="department_id" className="inp" defaultValue={defaultDepartmentId ?? departments[0]?.id}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <SubmitButton pendingText="Adding…" style={{ flex: "0 0 auto" }}>
          Add
        </SubmitButton>
      </div>

      <button type="button" className="linkbtn self-start" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? "− Hide extra details" : "+ Add more details (link, quantity, price, dates) — optional"}
      </button>

      {more && (
        <div className="grid-form">
          <div className="span2">
            <label className="lbl" htmlFor="add-link">Link</label>
            <input id="add-link" name="link" className="inp" type="url" placeholder="https://" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-qty">Quantity</label>
            <input id="add-qty" name="quantity" className="inp" inputMode="numeric" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-price">Unit price</label>
            <input id="add-price" name="unit_price" className="inp" inputMode="decimal" placeholder="£" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-part">Part number</label>
            <input id="add-part" name="part_number" className="inp" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-man">Manufacturer</label>
            <input id="add-man" name="manufacturer" className="inp" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-from">Shipped from</label>
            <input id="add-from" name="shipped_from" className="inp" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-need">Needed by</label>
            <input id="add-need" name="needed_by" className="inp" type="date" />
          </div>
          <div>
            <label className="lbl" htmlFor="add-lead">Lead time (days)</label>
            <input id="add-lead" name="lead_time_days" className="inp" inputMode="numeric" />
          </div>
        </div>
      )}
    </form>
  );
}
