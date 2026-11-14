-- =============================================================================
-- Sponsorship (spec §10): logging sponsor money, and the finance flag holder
-- acknowledging what was logged. Nothing waits on the acknowledgement.
-- =============================================================================

-- Anyone can log money a sponsor has given (credit that can only be spent
-- with that sponsor). The supplier must be marked as a sponsor by the admin.
create function public.log_sponsor_money(p_supplier_id uuid, p_amount_pence bigint, p_notes text default '')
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
    raise exception 'Pick a supplier marked as a sponsor (the admin marks sponsors under Admin → Suppliers)';
  end if;
  if p_amount_pence is null or p_amount_pence <= 0 then raise exception 'Enter the amount'; end if;

  v_ref := app_private.next_ref(v_season, 'S');
  insert into public.sponsor_funds (season_id, ref, supplier_id, amount_pence, notes, logged_by)
  values (v_season, v_ref, p_supplier_id, p_amount_pence, trim(coalesce(p_notes, '')), v_me)
  returning id into v_id;
  perform app_private.log_action('Logged sponsor money', 'sponsor_funds', v_id, v_ref, jsonb_build_object('amount_pence', p_amount_pence));
  return v_ref;
end;
$$;

-- The finance flag holder acknowledges a logged sponsorship (money or items).
create function public.acknowledge_sponsorship(p_kind text, p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me  uuid := public.current_member_id();
  v_ref text;
begin
  if not public.is_finance() then
    raise exception 'Only the finance flag holder acknowledges sponsorships' using errcode = '42501';
  end if;
  if p_kind = 'funds' then
    update public.sponsor_funds set acknowledged_by = v_me, acknowledged_at = now()
     where id = p_id and acknowledged_at is null returning ref into v_ref;
  elsif p_kind = 'item' then
    update public.sponsored_items set acknowledged_by = v_me, acknowledged_at = now()
     where id = p_id and acknowledged_at is null returning ref into v_ref;
  else
    raise exception 'Unknown sponsorship kind';
  end if;
  if v_ref is null then raise exception 'Already acknowledged, or not found'; end if;
  perform app_private.log_action('Acknowledged sponsorship', case when p_kind = 'funds' then 'sponsor_funds' else 'sponsored_items' end, p_id, v_ref);
end;
$$;

revoke all on function public.log_sponsor_money(uuid, bigint, text), public.acknowledge_sponsorship(text, uuid) from public, anon;
grant execute on function public.log_sponsor_money(uuid, bigint, text), public.acknowledge_sponsorship(text, uuid) to authenticated;
