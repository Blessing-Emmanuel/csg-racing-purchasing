-- =============================================================================
-- Display name.
--
-- full_name is the person's real full name, set when they create their
-- account. It's what the app shows on requests, approvals, comments and the
-- audit log, and members can no longer change it themselves.
--
-- display_name is what they'd like to be called: shown at the bottom of the
-- sidebar and in "Welcome back" on the dashboard. Null means "use my full
-- name".
-- =============================================================================

alter table public.members add column display_name text;

-- Sets the caller's display name. A blank name, or one the same as their full
-- name, goes back to using the full name.
create function public.update_my_display_name(p_display_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
  v_name text := regexp_replace(trim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if length(v_name) > 60 then raise exception 'Keep your display name under 60 characters'; end if;
  update public.members
     set display_name = case when v_name = '' or v_name = full_name then null else v_name end
   where id = v_me;
end;
$$;

revoke all on function public.update_my_display_name(text) from public, anon;
grant execute on function public.update_my_display_name(text) to authenticated;

-- Full names are fixed once the account is made, so the old self-service
-- function goes.
drop function public.update_my_name(text);
