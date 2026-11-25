-- =============================================================================
-- Currency: let the requester write the new columns on their own editable
-- requests (the existing row policies still decide which rows), and show
-- them in requests_view.
-- =============================================================================

grant insert (currency, exchange_rate, rate_date, shipping_original),
      update (currency, exchange_rate, rate_date, shipping_original)
  on public.requests to authenticated;

grant insert (unit_price_original), update (unit_price_original)
  on public.request_items to authenticated;

-- requests_view lists r.* as it was when it was made, so it's recreated to
-- pick up the new columns. Same definition as before.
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
