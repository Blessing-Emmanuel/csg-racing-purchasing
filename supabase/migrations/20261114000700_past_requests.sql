-- =============================================================================
-- Past requests: "Copy to to-buy list".
-- Rejected requests don't go back on the list by themselves; this button
-- copies a closed request's items onto the current season's list, added by
-- whoever clicks it. Works from past seasons too.
-- =============================================================================

create function public.copy_request_to_to_buy(p_request_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r       public.requests;
  v_count integer;
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into r from public.requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;
  if r.status not in ('delivered', 'rejected', 'cancelled', 'returned') then
    raise exception 'Only past requests can be copied to the to-buy list';
  end if;
  v_count := app_private.copy_items_to_to_buy(r.id);
  perform app_private.log_action('Copied request to to-buy list', 'requests', r.id, r.ref, jsonb_build_object('items', v_count));
  return v_count;
end;
$$;

-- The same for a fully sponsored item (its items are stored as JSON).
create function public.copy_sponsored_item_to_to_buy(p_sponsored_item_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  s       public.sponsored_items;
  v_count integer;
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into s from public.sponsored_items where id = p_sponsored_item_id;
  if not found then raise exception 'Sponsored item not found'; end if;
  insert into public.to_buy_items (season_id, name, department_id, added_by, link, quantity, unit_price_pence, part_number, manufacturer)
  select public.current_season_id(), coalesce(nullif(trim(i ->> 'name'), ''), s.title), s.department_id, public.current_member_id(),
         coalesce(i ->> 'link', ''), greatest(coalesce((i ->> 'quantity')::integer, 1), 1), (i ->> 'unit_price_pence')::bigint,
         coalesce(i ->> 'part_number', ''), coalesce(i ->> 'manufacturer', '')
    from jsonb_array_elements(case when jsonb_array_length(s.items) > 0 then s.items else jsonb_build_array(jsonb_build_object('name', s.title)) end) i;
  get diagnostics v_count = row_count;
  perform app_private.log_action('Copied sponsored item to to-buy list', 'sponsored_items', s.id, s.ref);
  return v_count;
end;
$$;

revoke all on function public.copy_request_to_to_buy(uuid), public.copy_sponsored_item_to_to_buy(uuid) from public, anon;
grant execute on function public.copy_request_to_to_buy(uuid), public.copy_sponsored_item_to_to_buy(uuid) to authenticated;
