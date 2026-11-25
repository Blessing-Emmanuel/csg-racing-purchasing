-- =============================================================================
-- "No VAT" option.
--
-- Some purchases have no UK VAT: suppliers that aren't VAT-registered,
-- zero-rated items, and most orders from abroad (customs charges import VAT
-- and duty on delivery instead, which goes in "Shipping and duty"). With
-- no_vat set, VAT is £0 and the total is items plus shipping and duty.
-- =============================================================================

alter table public.requests add column no_vat boolean not null default false;

grant insert (no_vat), update (no_vat) on public.requests to authenticated;

-- Same as before, plus the no_vat case. src/lib/money.ts (calcTotals) uses
-- the same formula for the form's preview.
create or replace function app_private.calc_request_totals()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_subtotal  bigint;
  v_balance   bigint;
begin
  -- Once ordered (or closed) the figures are frozen.
  if tg_op = 'UPDATE' then
    if old.status not in ('draft', 'submitted', 'awaiting_supervisor', 'changes_requested', 'approved') then
      return new;
    end if;
  end if;

  -- Editable requests pick up the current VAT rate.
  if new.status in ('draft', 'changes_requested') then
    select vat_rate_percent into new.vat_rate_percent from public.settings where id = 1;
  end if;

  select coalesce(sum(quantity * coalesce(unit_price_pence, 0)), 0)
    into v_subtotal
    from public.request_items where request_id = new.id;

  if new.shipping_included then
    new.shipping_pence := 0;
  end if;

  new.subtotal_pence := v_subtotal;
  if new.no_vat then
    new.vat_pence   := 0;
    new.total_pence := v_subtotal + new.shipping_pence;
  elsif new.prices_include_vat then
    new.vat_pence   := round(v_subtotal * new.vat_rate_percent / (100 + new.vat_rate_percent));
    new.total_pence := v_subtotal + new.shipping_pence;
  else
    new.vat_pence   := round(v_subtotal * new.vat_rate_percent / 100);
    new.total_pence := v_subtotal + new.vat_pence + new.shipping_pence;
  end if;

  -- Store credit covers what it can; the rest comes from the department budget.
  if new.sponsorship = 'sponsor_money' and new.supplier_id is not null then
    v_balance := greatest(public.sponsor_balance(new.supplier_id, new.season_id, new.id), 0);
    new.sponsor_amount_pence := least(new.total_pence, v_balance);
  else
    new.sponsor_amount_pence := 0;
  end if;
  new.budget_amount_pence := new.total_pence - new.sponsor_amount_pence;

  return new;
end;
$$;

-- requests_view picks up the new column.
drop view public.requests_view;
create view public.requests_view with (security_invoker = true) as
select
  r.*,
  case
    when r.status = 'ordered' and r.expected_arrival is not null and r.expected_arrival < public.london_today()
      then 'awaiting_proof'
    else r.status::text
  end as display_status,
  case
    when r.needed_by is not null and r.lead_time_days is not null then r.needed_by - r.lead_time_days
  end as order_by,
  d.name  as department_name,
  s.name  as supplier_name,
  m.full_name as requester_name,
  m.role      as requester_role,
  md.name     as requester_department_name
from public.requests r
left join public.departments d on d.id = r.department_id
left join public.suppliers s on s.id = r.supplier_id
join public.members m on m.id = r.requester_id
left join public.departments md on md.id = m.department_id;

grant select on public.requests_view to authenticated;
