-- =============================================================================
-- To-buy list: turning items into a draft request.
-- =============================================================================

-- Creates a draft request owned by the caller from one or more to-buy items,
-- copying over everything that was filled in. The items stay on the list
-- (linked to the draft) until the request is submitted. Anyone can turn
-- anyone's items into a request. Returns the new request's id.
create function public.create_request_from_to_buy(p_item_ids uuid[])
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me       uuid := public.current_member_id();
  v_season   uuid := public.current_season_id();
  v_count    integer;
  v_dept     uuid;
  v_title    text;
  v_request  uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;

  -- Lock the chosen items so two people can't take the same ones at once.
  perform 1 from public.to_buy_items where id = any(p_item_ids) for update;

  select count(*) into v_count
    from public.to_buy_items
   where id = any(p_item_ids) and season_id = v_season and request_id is null;
  if v_count = 0 then
    raise exception 'Pick at least one item that is still on the to-buy list';
  end if;
  if v_count < coalesce(array_length(p_item_ids, 1), 0) then
    raise exception 'Some of those items are already in a draft request, or are from a past season';
  end if;

  -- The first item's department (the requester can change it).
  select department_id, case when v_count = 1 then name else '' end
    into v_dept, v_title
    from public.to_buy_items where id = any(p_item_ids) order by created_at limit 1;

  insert into public.requests (season_id, requester_id, title, department_id, needed_by, lead_time_days)
  select v_season, v_me, v_title, v_dept, min(needed_by), max(lead_time_days)
    from public.to_buy_items where id = any(p_item_ids)
  returning id into v_request;

  insert into public.request_items (request_id, position, name, quantity, unit_price_pence,
                                    part_number, manufacturer, link, shipped_from)
  select v_request, row_number() over (order by created_at) - 1, name, coalesce(quantity, 1), unit_price_pence,
         part_number, manufacturer, link, shipped_from
    from public.to_buy_items where id = any(p_item_ids);

  update public.to_buy_items set request_id = v_request where id = any(p_item_ids);
  return v_request;
end;
$$;

revoke all on function public.create_request_from_to_buy(uuid[]) from public, anon;
grant execute on function public.create_request_from_to_buy(uuid[]) to authenticated;

-- "Who" columns default to the caller. (Triggers also set them, so the client
-- can never pick someone else; the defaults just make that clear to the API.)
alter table public.to_buy_items alter column added_by set default public.current_member_id();
alter table public.requests alter column requester_id set default public.current_member_id();
alter table public.reimbursement_claims alter column claimant_id set default public.current_member_id();
alter table public.comments alter column author_id set default public.current_member_id();
alter table public.request_attachments alter column uploaded_by set default public.current_member_id();
