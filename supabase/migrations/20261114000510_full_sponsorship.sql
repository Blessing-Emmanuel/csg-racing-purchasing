-- =============================================================================
-- Fully sponsored items (spec §10): the team pays £0, so there's nothing to
-- approve. The requester fills in the normal request form; "Log as sponsored
-- item" turns the draft into a Sponsorship log entry (S-001 ...) recording
-- the full value, then removes the draft. The finance flag holder is emailed
-- and acknowledges it.
-- =============================================================================

create function public.log_full_sponsorship(p_request_id uuid)
returns text  -- the new S- reference
language plpgsql security definer set search_path = ''
as $$
declare
  v_me  uuid := public.current_member_id();
  r     public.requests;
  v_ref text;
  v_id  uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);
  if r.requester_id <> v_me then
    raise exception 'Only the person who made this draft can log it' using errcode = '42501';
  end if;
  if r.status <> 'draft' or r.sponsorship <> 'full' then
    raise exception 'Only a draft marked "Fully sponsored" can be logged this way';
  end if;
  if not public.is_current_season(r.season_id) then raise exception 'Past seasons are read-only'; end if;
  if trim(r.title) = '' then raise exception 'Add a title'; end if;
  if r.department_id is null then raise exception 'Pick a department'; end if;
  if r.supplier_id is null then raise exception 'Add the sponsor as the supplier'; end if;
  if not exists (select 1 from public.request_items where request_id = r.id and trim(name) <> '') then
    raise exception 'Add at least one item';
  end if;

  v_ref := app_private.next_ref(r.season_id, 'S');
  insert into public.sponsored_items (season_id, ref, kind, supplier_id, department_id, title, items,
                                      full_value_pence, team_paid_pence, notes, logged_by)
  values (r.season_id, v_ref, 'full', r.supplier_id, r.department_id, r.title,
          coalesce((select jsonb_agg(jsonb_build_object(
                      'name', name, 'quantity', quantity, 'unit_price_pence', unit_price_pence,
                      'part_number', part_number, 'manufacturer', manufacturer, 'link', link) order by position)
                      from public.request_items where request_id = r.id), '[]'::jsonb),
          r.total_pence, 0, trim(r.purpose || case when trim(r.notes) <> '' then E'\n' || r.notes else '' end), v_me)
  returning id into v_id;

  -- The things on the to-buy list that this covered are no longer needed.
  delete from public.to_buy_items where request_id = r.id;
  delete from public.requests where id = r.id;

  perform app_private.log_action('Logged fully sponsored item', 'sponsored_items', v_id, v_ref);
  return v_ref;
end;
$$;

revoke all on function public.log_full_sponsorship(uuid) from public, anon;
grant execute on function public.log_full_sponsorship(uuid) to authenticated;
