-- =============================================================================
-- Prices in other currencies.
--
-- A request has a currency (GBP by default). Item prices and shipping are
-- typed in that currency and kept as typed (unit_price_original,
-- shipping_original). The pound amounts the rest of the app uses
-- (unit_price_pence, shipping_pence, and the totals worked out from them) are
-- the typed amounts times exchange_rate: pounds for one unit of the currency.
--
-- The app fetches the rate (European Central Bank daily rate) and sets it
-- with set_exchange_rate: while the request is being edited, again when it's
-- submitted (that locks it for approval), and once more when the supervisor
-- marks it ordered, because that's when the money is actually spent.
-- =============================================================================

alter table public.requests
  add column currency text not null default 'GBP' check (currency in ('GBP', 'EUR', 'USD', 'JPY', 'CNY')),
  add column exchange_rate numeric(16, 8) not null default 1 check (exchange_rate > 0),
  add column rate_date date,
  add column shipping_original numeric(14, 2) check (shipping_original >= 0);

alter table public.request_items
  add column unit_price_original numeric(14, 2) check (unit_price_original >= 0);

-- Existing requests are all in pounds: their typed amounts are the pound amounts.
update public.request_items set unit_price_original = unit_price_pence / 100.0 where unit_price_pence is not null;
update public.requests set shipping_original = shipping_pence / 100.0;

-- Sets a request's exchange rate and re-works-out the pound prices from the
-- typed ones. The requester can do this while editing; the supervisor when
-- ordering. Totals follow through the existing triggers.
create function public.set_exchange_rate(p_request_id uuid, p_rate numeric, p_rate_date date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into r from public.requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;
  if r.currency = 'GBP' then return; end if;
  if p_rate is null or p_rate <= 0 then raise exception 'That exchange rate isn''t valid'; end if;

  if not (
    (r.status in ('draft', 'changes_requested') and r.requester_id = public.current_member_id())
    or (r.status = 'approved' and public.is_supervisor())
  ) then
    raise exception 'The exchange rate can''t be changed now' using errcode = '42501';
  end if;

  update public.request_items
     set unit_price_pence = round(unit_price_original * p_rate * 100)
   where request_id = r.id and unit_price_original is not null;

  update public.requests
     set exchange_rate = p_rate,
         rate_date = p_rate_date,
         shipping_pence = case when shipping_included then 0 else round(coalesce(shipping_original, 0) * p_rate * 100) end
   where id = r.id;
end;
$$;

revoke all on function public.set_exchange_rate(uuid, numeric, date) from public, anon;
grant execute on function public.set_exchange_rate(uuid, numeric, date) to authenticated;
