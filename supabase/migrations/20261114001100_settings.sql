-- =============================================================================
-- Settings (spec §16): what every member can change about themselves.
-- Members have no direct write access to their row, so these functions are
-- the only way, and each touches only the caller's own row.
-- =============================================================================

create function public.update_my_name(p_full_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if length(v_name) < 2 then raise exception 'Enter your full name'; end if;
  update public.members set full_name = v_name where id = public.current_member_id();
end;
$$;

create function public.set_my_theme(p_theme public.theme_pref)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  update public.members set theme = p_theme where id = public.current_member_id();
end;
$$;

-- Called when someone finishes or skips the walkthrough, so it isn't shown
-- again on sign-in. It can still be replayed any time.
create function public.complete_tour()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  update public.members set tour_completed_at = now()
   where id = public.current_member_id() and tour_completed_at is null;
end;
$$;

revoke all on function public.update_my_name(text), public.set_my_theme(public.theme_pref), public.complete_tour() from public, anon;
grant execute on function public.update_my_name(text), public.set_my_theme(public.theme_pref), public.complete_tour() to authenticated;
