-- =============================================================================
-- Starting a new season (spec §4). Admin only.
--
-- The new season becomes current and the old one becomes read-only. The admin
-- chooses whether to carry over:
--   * open to-buy items (moved to the new season), and
--   * undelivered orders (ordered, not yet delivered: moved to the new season
--     with a new reference, so proof can still be added).
-- Reference numbers restart at 001.
-- =============================================================================

create function public.start_new_season(p_name text, p_carry_to_buy boolean default true, p_carry_undelivered boolean default true)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_old    uuid := public.current_season_id();
  v_old_name text;
  v_new    uuid;
  r        record;
  v_ref    text;
begin
  perform app_private.require_admin();
  if p_name !~ '^\d{4}/\d{2}$' then raise exception 'Name the season like 2027/28'; end if;
  if exists (select 1 from public.seasons where name = p_name) then raise exception 'That season already exists'; end if;
  select name into v_old_name from public.seasons where id = v_old;

  update public.seasons set is_current = false where is_current;
  insert into public.seasons (name, is_current) values (p_name, true) returning id into v_new;

  if p_carry_to_buy and v_old is not null then
    -- Open items: not in a request, or only in a draft (the draft stays behind).
    update public.to_buy_items t
       set season_id = v_new, request_id = null
     where t.season_id = v_old
       and (t.request_id is null or exists (select 1 from public.requests q where q.id = t.request_id and q.status = 'draft'));
  end if;

  if p_carry_undelivered and v_old is not null then
    for r in select * from public.requests where season_id = v_old and status = 'ordered' order by ref loop
      v_ref := app_private.next_ref(v_new, 'R');
      update public.requests
         set season_id = v_new, ref = v_ref, carried_over_from = v_old_name || ' ' || coalesce(r.ref, '')
       where id = r.id;
      insert into public.request_activity (request_id, actor_id, message)
      values (r.id, public.current_member_id(), 'carried this order over from ' || v_old_name || ' (was ' || coalesce(r.ref, 'no reference') || ')');
    end loop;
  end if;

  perform app_private.log_action('Started new season', 'seasons', v_new, p_name,
    jsonb_build_object('carry_to_buy', p_carry_to_buy, 'carry_undelivered', p_carry_undelivered));
  return v_new;
end;
$$;

revoke all on function public.start_new_season(text, boolean, boolean) from public, anon;
grant execute on function public.start_new_season(text, boolean, boolean) to authenticated;
