-- =============================================================================
-- Cash sponsorship.
--
-- Money a sponsor gives us comes in two kinds now:
--   credit  store credit: can only be spent on orders from that sponsor
--           (the "Pay with store credit" option on a request)
--   cash    money we can spend on anything
-- Both count in the team's overall budget on the dashboard. Only store credit
-- has a per-sponsor balance.
-- =============================================================================

alter table public.sponsor_funds
  add column kind text not null default 'credit' check (kind in ('credit', 'cash'));

-- Store credit left with a sponsor. Cash is left out: it isn't tied to them.
create or replace function public.sponsor_balance(p_supplier_id uuid, p_season_id uuid, p_exclude_request uuid default null)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select
    coalesce((select sum(amount_pence) from public.sponsor_funds
              where supplier_id = p_supplier_id and season_id = p_season_id and kind = 'credit'), 0)
    - coalesce((select sum(sponsor_amount_pence) from public.requests
                where supplier_id = p_supplier_id and season_id = p_season_id
                  and sponsorship = 'sponsor_money'
                  and status in ('approved', 'ordered', 'delivered', 'return_requested')
                  and id is distinct from p_exclude_request), 0)
$$;

-- Logging money now says which kind it is.
drop function public.log_sponsor_money(uuid, bigint, text);

create function public.log_sponsor_money(p_supplier_id uuid, p_amount_pence bigint, p_notes text default '', p_kind text default 'credit')
returns text  -- the new S- reference
language plpgsql security definer set search_path = ''
as $$
declare
  v_me     uuid := public.current_member_id();
  v_season uuid := public.current_season_id();
  v_ref    text;
  v_id     uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.suppliers where id = p_supplier_id and is_sponsor) then
    raise exception 'Pick a sponsor';
  end if;
  if p_amount_pence is null or p_amount_pence <= 0 then raise exception 'Enter the amount'; end if;
  if p_kind not in ('credit', 'cash') then raise exception 'Pick store credit or cash'; end if;

  v_ref := app_private.next_ref(v_season, 'S');
  insert into public.sponsor_funds (season_id, ref, supplier_id, amount_pence, notes, logged_by, kind)
  values (v_season, v_ref, p_supplier_id, p_amount_pence, trim(coalesce(p_notes, '')), v_me, p_kind)
  returning id into v_id;
  perform app_private.log_action(case when p_kind = 'cash' then 'Logged cash sponsorship' else 'Logged store credit' end,
                                 'sponsor_funds', v_id, v_ref, jsonb_build_object('amount_pence', p_amount_pence));
  return v_ref;
end;
$$;

revoke all on function public.log_sponsor_money(uuid, bigint, text, text) from public, anon;
grant execute on function public.log_sponsor_money(uuid, bigint, text, text) to authenticated;
