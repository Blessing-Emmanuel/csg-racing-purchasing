-- =============================================================================
-- Accounts: functions the admin uses to manage members.
--
-- These run as the signed-in admin (not the service role), so the audit log
-- records who did what. The server action does the parts only the auth admin
-- API can do (sending the invite email, banning or unbanning the auth user).
-- =============================================================================

-- Shared guard: raise unless the caller is the admin.
create function app_private.require_admin()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
begin
  if v_me is null or not public.is_admin() then
    raise exception 'Only the admin can do this' using errcode = '42501';
  end if;
  return v_me;
end;
$$;

-- Adds an invited member, or updates one that hasn't signed up yet.
-- Returns the member id. The invite token itself is added by admin_create_invite.
create function public.admin_invite_member(
  p_uni_email text, p_role public.member_role, p_department_id uuid,
  p_is_admin boolean default false, p_is_finance boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_email  text := lower(trim(p_uni_email));
  v_id     uuid;
  v_signed_up boolean;
begin
  perform app_private.require_admin();
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Enter a valid uni email';
  end if;
  if p_role = 'head' and p_department_id is null then
    raise exception 'A head needs a department';
  end if;
  if exists (select 1 from public.members where backup_email = v_email) then
    raise exception 'That email is already someone''s backup email';
  end if;

  select id, auth_user_id is not null into v_id, v_signed_up from public.members where uni_email = v_email;
  if v_signed_up then
    raise exception 'That person already has an account';
  end if;

  if v_id is null then
    insert into public.members (uni_email, role, department_id, is_admin, is_finance)
    values (v_email, p_role, case when p_role = 'head' then p_department_id end, p_is_admin, p_is_finance)
    returning id into v_id;
  else
    update public.members
       set role = p_role, department_id = case when p_role = 'head' then p_department_id end,
           is_admin = p_is_admin, is_finance = p_is_finance, active = true
     where id = v_id;
  end if;

  perform app_private.log_action('Invited member', 'members', v_id, null,
    jsonb_build_object('uni_email', v_email, 'role', p_role));
  return v_id;
end;
$$;

-- Stores a new invite token (hashed) for someone who hasn't signed up.
-- Any older unused invite for them stops working. Links last 7 days.
create function public.admin_create_invite(p_member_id uuid, p_token_hash text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := app_private.require_admin();
begin
  if exists (select 1 from public.members where id = p_member_id and auth_user_id is not null) then
    raise exception 'That person already has an account';
  end if;
  update public.invites set expires_at = now() where member_id = p_member_id and used_at is null and expires_at > now();
  insert into public.invites (member_id, token_hash, expires_at, created_by)
  values (p_member_id, p_token_hash, now() + interval '7 days', v_me);
end;
$$;

-- Role, department and flags. The admin flag moves with transfer_admin instead.
create function public.admin_update_member(
  p_member_id uuid, p_role public.member_role, p_department_id uuid, p_is_finance boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app_private.require_admin();
  if p_role = 'head' and p_department_id is null then
    raise exception 'A head needs a department';
  end if;
  update public.members
     set role = p_role,
         department_id = case when p_role = 'head' then p_department_id end,
         is_finance = p_is_finance
   where id = p_member_id;
  if not found then raise exception 'Member not found'; end if;
end;
$$;

-- Inactive members can't sign in and lose all access, but everything they did
-- stays. Members are never deleted.
create function public.admin_set_member_active(p_member_id uuid, p_active boolean)
returns uuid  -- the auth user id, so the server action can ban or unban it
language plpgsql security definer set search_path = ''
as $$
declare
  v_me   uuid := app_private.require_admin();
  v_auth uuid;
begin
  if p_member_id = v_me and not p_active then
    raise exception 'You can''t make yourself inactive. Transfer admin first.';
  end if;
  update public.members set active = p_active where id = p_member_id returning auth_user_id into v_auth;
  if not found then raise exception 'Member not found'; end if;
  perform app_private.log_action(case when p_active then 'Reactivated member' else 'Made member inactive' end,
    'members', p_member_id, null);
  return v_auth;
end;
$$;

-- Hands the admin role to another active member. The caller stops being admin.
create function public.transfer_admin(p_member_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := app_private.require_admin();
begin
  if p_member_id = v_me then
    raise exception 'You''re already the admin';
  end if;
  if not exists (select 1 from public.members where id = p_member_id and active and auth_user_id is not null) then
    raise exception 'Pick an active member who has finished signing up';
  end if;
  update public.members set is_admin = true where id = p_member_id;
  update public.members set is_admin = false where id = v_me;
  perform app_private.log_action('Transferred admin', 'members', p_member_id, null);
end;
$$;

-- Checks that a member's sign-in email can be switched to their backup email,
-- and logs it. Allowed for the admin, or for the person themselves.
-- Returns the auth user id and the backup email; the server action then
-- changes the auth account's email.
create function public.prepare_switch_to_backup_email(p_member_id uuid)
returns table (auth_user_id uuid, backup_email text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
  m    record;
begin
  if v_me is null or (v_me <> p_member_id and not public.is_admin()) then
    raise exception 'Only the admin or the member can do this' using errcode = '42501';
  end if;
  select * into m from public.members where id = p_member_id;
  if m.auth_user_id is null then raise exception 'They haven''t signed up yet'; end if;
  if m.backup_email is null or m.backup_email_confirmed_at is null then
    raise exception 'Their backup email isn''t confirmed yet';
  end if;
  perform app_private.log_action('Switched sign-in email to backup', 'members', p_member_id, null,
    jsonb_build_object('email', m.backup_email));
  return query select m.auth_user_id, m.backup_email;
end;
$$;

revoke all on function
  public.admin_invite_member(text, public.member_role, uuid, boolean, boolean),
  public.admin_create_invite(uuid, text),
  public.admin_update_member(uuid, public.member_role, uuid, boolean),
  public.admin_set_member_active(uuid, boolean),
  public.transfer_admin(uuid),
  public.prepare_switch_to_backup_email(uuid)
from public, anon;
grant execute on function
  public.admin_invite_member(text, public.member_role, uuid, boolean, boolean),
  public.admin_create_invite(uuid, text),
  public.admin_update_member(uuid, public.member_role, uuid, boolean),
  public.admin_set_member_active(uuid, boolean),
  public.transfer_admin(uuid),
  public.prepare_switch_to_backup_email(uuid)
to authenticated;

revoke all on function app_private.require_admin() from public;
