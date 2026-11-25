-- =============================================================================
-- The approval flow (spec §6).
--
-- Every status change goes through one of these functions. Each one locks
-- the request, checks who is calling and what state it's in, makes the
-- change, and writes the activity timeline and the audit log. The client can't
-- write `status` at all (no column grant), so these are the only way.
--
--   draft ─submit─▶ submitted ─TP approves─▶ awaiting_supervisor ─Sup approves─▶ approved
--     (TP's own requests start at awaiting_supervisor; the supervisor's own go
--      straight to approved)
--   submitted / awaiting_supervisor ─request changes─▶ changes_requested ─resubmit─▶ back
--   submitted / awaiting_supervisor ─reject─▶ rejected (final)
--   submitted … approved ─cancel─▶ cancelled
-- =============================================================================

-- Notifications go to the uni email until the sign-in email has been switched
-- to the backup (when the uni email is closed).
alter table public.members add column use_backup_email boolean not null default false;

create or replace function public.prepare_switch_to_backup_email(p_member_id uuid)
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
  update public.members set use_backup_email = true where id = p_member_id;
  perform app_private.log_action('Switched sign-in email to backup', 'members', p_member_id, null,
    jsonb_build_object('email', m.backup_email));
  return query select m.auth_user_id, m.backup_email;
end;
$$;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Adds a line to a request's activity timeline, as the caller.
create function app_private.add_activity(
  p_request_id uuid, p_message text, p_comment text default null, p_pill public.request_status default null
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.request_activity (request_id, actor_id, message, comment, pill)
  values (p_request_id, public.current_member_id(), p_message, nullif(trim(coalesce(p_comment, '')), ''), p_pill);
$$;

-- A fingerprint of a request's items and total. If the supervisor asks for
-- changes and this is different on resubmit, Team Principal Approval was
-- given on different contents, so it has to be given again.
create function app_private.items_snapshot(p_request_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select md5(coalesce((
    select string_agg(format('%s|%s|%s', name, quantity, unit_price_pence), ';' order by position, id)
      from public.request_items where request_id = p_request_id
  ), '') || '#' || (select total_pence from public.requests where id = p_request_id))
$$;

-- How many of a member's deliveries are overdue for proof: ordered, past the
-- expected arrival date, and no confirmed photo yet (it would be delivered).
create function public.overdue_count(p_member_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.requests
   where requester_id = p_member_id
     and status = 'ordered'
     and expected_arrival is not null
     and expected_arrival < public.london_today()
$$;

-- Blocked from submitting: at or over the cap, with no override running.
create function public.is_blocked(p_member_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.overdue_count(p_member_id) >= (select overdue_cap from public.settings where id = 1)
     and not exists (select 1 from public.proof_overrides where member_id = p_member_id and expires_at > now())
$$;

-- Copies a request's items onto the to-buy list (current season), added by
-- the caller. Used when a cancelled request's items go back on the list and
-- by "Copy to to-buy list" on past requests.
create function app_private.copy_items_to_to_buy(p_request_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r       record;
  v_count integer;
begin
  select * into r from public.requests where id = p_request_id;
  insert into public.to_buy_items (season_id, name, department_id, added_by, link, quantity, unit_price_pence,
                                   part_number, manufacturer, shipped_from, needed_by, lead_time_days)
  select public.current_season_id(), coalesce(nullif(trim(i.name), ''), r.title), r.department_id,
         public.current_member_id(), i.link, i.quantity, i.unit_price_pence, i.part_number, i.manufacturer,
         i.shipped_from,
         case when r.needed_by >= public.london_today() then r.needed_by end,
         r.lead_time_days
    from public.request_items i where i.request_id = p_request_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Locks and returns a request, or raises if it doesn't exist.
create function app_private.lock_request(p_request_id uuid)
returns public.requests
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id for update;
  if not found then raise exception 'Request not found'; end if;
  return r;
end;
$$;

-- -----------------------------------------------------------------------------
-- Submit and resubmit
-- -----------------------------------------------------------------------------

create function public.submit_request(p_request_id uuid)
returns public.request_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_me       uuid := public.current_member_id();
  v_role     public.member_role;
  r          public.requests;
  v_next     public.request_status;
  v_reset    boolean := false;
  v_message  text;
  v_bad      integer;
  v_first    boolean;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);

  if r.requester_id <> v_me then
    raise exception 'Only the person who made this request can submit it' using errcode = '42501';
  end if;
  if r.status not in ('draft', 'changes_requested') then
    raise exception 'This request has already been submitted';
  end if;
  if not public.is_current_season(r.season_id) then
    raise exception 'Past seasons are read-only';
  end if;
  if r.sponsorship = 'full' then
    raise exception 'Fully sponsored items are logged on the Sponsorship page, not submitted for approval';
  end if;

  -- Every required field and at least one complete item.
  if trim(r.title) = '' then raise exception 'Add a title'; end if;
  if r.department_id is null then raise exception 'Pick a department'; end if;
  if r.supplier_id is null then raise exception 'Add a supplier'; end if;
  if trim(r.purpose) = '' then raise exception 'Say what it''s for'; end if;
  if not exists (select 1 from public.request_items where request_id = r.id) then
    raise exception 'Add at least one item';
  end if;
  select count(*) into v_bad from public.request_items
   where request_id = r.id and (trim(name) = '' or unit_price_pence is null);
  if v_bad > 0 then raise exception 'Every item needs a name and a unit price'; end if;
  if r.sponsorship = 'partial' and r.sponsor_full_value_pence is null then
    raise exception 'Add the full value before the discount';
  end if;
  if r.sponsorship = 'sponsor_money'
     and not exists (select 1 from public.suppliers where id = r.supplier_id and is_sponsor) then
    raise exception 'Sponsor money can only be used when the supplier is that sponsor';
  end if;

  -- The overdue-proof cap (spec §8). Drafts can still be written.
  if public.is_blocked(v_me) then
    raise exception 'You have % deliveries overdue for proof, so you can''t submit new requests until photos are added and confirmed, or the Team Principal or admin gives you an override',
      public.overdue_count(v_me);
  end if;

  select role into v_role from public.members where id = v_me;
  v_first := r.status = 'draft';

  if v_role = 'supervisor' then
    -- The supervisor pays with the team card anyway: no approval needed.
    v_next := 'approved';
    v_message := 'submitted the request. No approval needed: the supervisor places the order';
  elsif v_role = 'team_principal' then
    -- Nobody approves their own request: straight to Supervisor Approval.
    v_next := 'awaiting_supervisor';
    v_message := case when r.status = 'draft' then 'submitted the request. It skips Team Principal Approval because the Team Principal raised it'
                      else 'resubmitted the request' end;
  elsif r.status = 'draft' then
    v_next := 'submitted';
    v_message := 'submitted the request';
  elsif r.changes_requested_stage = 'team_principal' then
    v_next := 'submitted';
    v_message := 'resubmitted the request';
  elsif app_private.items_snapshot(r.id) is distinct from r.changes_snapshot then
    -- The supervisor asked for changes and the items or total changed.
    v_next := 'submitted';
    v_reset := true;
    v_message := 'resubmitted the request. Sent back for Team Principal Approval because the items or total changed';
  else
    v_next := 'awaiting_supervisor';
    v_message := 'resubmitted the request';
  end if;

  update public.requests
     set status = v_next,
         ref = coalesce(ref, app_private.next_ref(season_id, 'R')),
         submitted_at = coalesce(submitted_at, now()),
         changes_requested_stage = null,
         changes_snapshot = null
   where id = r.id
  returning * into r;

  -- Partly sponsored: keep the Sponsorship log entry in step with the request.
  if r.sponsorship = 'partial' then
    update public.sponsored_items
       set title = r.title, supplier_id = r.supplier_id, department_id = r.department_id,
           full_value_pence = r.sponsor_full_value_pence, team_paid_pence = r.total_pence
     where request_id = r.id;
    if not found then
      insert into public.sponsored_items (season_id, ref, kind, supplier_id, department_id, title,
                                          full_value_pence, team_paid_pence, request_id, logged_by)
      values (r.season_id, app_private.next_ref(r.season_id, 'S'), 'partial', r.supplier_id, r.department_id, r.title,
              r.sponsor_full_value_pence, r.total_pence, r.id, v_me);
    end if;
  end if;

  perform app_private.add_activity(r.id, v_message, null, v_next);
  perform app_private.log_action(case when v_first then 'Submitted request'
                                      when v_reset then 'Resubmitted request (Team Principal Approval reset)'
                                      else 'Resubmitted request' end,
                                 'requests', r.id, r.ref);
  return v_next;
end;
$$;

-- -----------------------------------------------------------------------------
-- Reviews: approve, request changes, reject
-- -----------------------------------------------------------------------------

create function public.review_request(p_request_id uuid, p_decision public.review_decision, p_comment text default '')
returns public.request_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_me     uuid := public.current_member_id();
  r        public.requests;
  v_stage  public.review_stage;
  v_next   public.request_status;
  v_label  text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);

  if r.status = 'submitted' then
    if not public.is_team_principal() then
      raise exception 'Only the Team Principal can give Team Principal Approval' using errcode = '42501';
    end if;
    v_stage := 'team_principal';
    v_label := 'Team Principal Approval';
  elsif r.status = 'awaiting_supervisor' then
    if not public.is_supervisor() then
      raise exception 'Only the supervisor can give Supervisor Approval' using errcode = '42501';
    end if;
    v_stage := 'supervisor';
    v_label := 'Supervisor Approval';
  else
    raise exception 'This request isn''t waiting for a review';
  end if;

  if r.requester_id = v_me then
    raise exception 'You can''t review your own request' using errcode = '42501';
  end if;
  if p_decision in ('changes', 'reject') and trim(coalesce(p_comment, '')) = '' then
    raise exception 'Add a comment saying why';
  end if;

  insert into public.reviews (request_id, stage, reviewer_id, decision, comment)
  values (r.id, v_stage, v_me, p_decision, trim(coalesce(p_comment, '')));

  if p_decision = 'approve' then
    v_next := case when v_stage = 'team_principal' then 'awaiting_supervisor' else 'approved' end;
    update public.requests set status = v_next where id = r.id;
    perform app_private.add_activity(r.id, 'approved (' || v_label || ')', p_comment, 'approved');
  elsif p_decision = 'changes' then
    v_next := 'changes_requested';
    update public.requests
       set status = v_next, changes_requested_stage = v_stage, changes_snapshot = app_private.items_snapshot(r.id)
     where id = r.id;
    perform app_private.add_activity(r.id, 'requested changes', p_comment, 'changes_requested');
  else
    v_next := 'rejected';
    update public.requests set status = v_next, closed_at = now() where id = r.id;
    perform app_private.add_activity(r.id, 'rejected the request', p_comment, 'rejected');
  end if;

  perform app_private.log_action(
    case p_decision when 'approve' then 'Approved (' || v_label || ')'
                    when 'changes' then 'Requested changes (' || v_label || ')'
                    else 'Rejected (' || v_label || ')' end,
    'requests', r.id, r.ref, jsonb_build_object('comment', p_comment));
  return v_next;
end;
$$;

-- -----------------------------------------------------------------------------
-- Cancel
-- -----------------------------------------------------------------------------

create function public.cancel_request(p_request_id uuid, p_add_back boolean default false)
returns integer  -- how many items went back on the to-buy list
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := public.current_member_id();
  r       public.requests;
  v_added integer := 0;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);
  if r.requester_id <> v_me then
    raise exception 'Only the person who made this request can cancel it' using errcode = '42501';
  end if;
  if r.status in ('ordered', 'delivered', 'return_requested') then
    raise exception 'This has been ordered and can''t be cancelled. If it needs to go back, request a return.';
  end if;
  if r.status not in ('submitted', 'awaiting_supervisor', 'changes_requested', 'approved') then
    raise exception 'This request can''t be cancelled';
  end if;

  update public.requests set status = 'cancelled', closed_at = now() where id = r.id;
  if p_add_back then
    v_added := app_private.copy_items_to_to_buy(r.id);
  end if;
  perform app_private.add_activity(r.id,
    'cancelled the request' || case when v_added > 0 then ' and put the items back on the to-buy list' else '' end,
    null, 'cancelled');
  perform app_private.log_action('Cancelled request', 'requests', r.id, r.ref, jsonb_build_object('added_back', v_added));
  return v_added;
end;
$$;

-- -----------------------------------------------------------------------------
-- Urgent flag (Team Principal only)
-- -----------------------------------------------------------------------------

create function public.set_urgent(p_request_id uuid, p_urgent boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  if not public.is_team_principal() then
    raise exception 'Only the Team Principal can mark requests urgent' using errcode = '42501';
  end if;
  r := app_private.lock_request(p_request_id);
  if r.status in ('draft', 'delivered', 'rejected', 'cancelled', 'returned') then
    raise exception 'Only active requests can be marked urgent';
  end if;
  if r.urgent = p_urgent then return; end if;
  update public.requests set urgent = p_urgent where id = r.id;
  perform app_private.add_activity(r.id, case when p_urgent then 'marked it urgent' else 'removed the urgent flag' end);
  perform app_private.log_action(case when p_urgent then 'Marked urgent' else 'Removed urgent flag' end,
                                 'requests', r.id, r.ref);
end;
$$;

-- Comments also appear in the audit log through the generic trigger.

revoke all on function
  public.submit_request(uuid), public.review_request(uuid, public.review_decision, text),
  public.cancel_request(uuid, boolean), public.set_urgent(uuid, boolean),
  public.overdue_count(uuid), public.is_blocked(uuid)
from public, anon;
grant execute on function
  public.submit_request(uuid), public.review_request(uuid, public.review_decision, text),
  public.cancel_request(uuid, boolean), public.set_urgent(uuid, boolean),
  public.overdue_count(uuid), public.is_blocked(uuid)
to authenticated;

-- Several activity lines can be written in one transaction; clock_timestamp()
-- keeps them in the order they happened (now() would give them all one time).
alter table public.request_activity alter column created_at set default clock_timestamp();
