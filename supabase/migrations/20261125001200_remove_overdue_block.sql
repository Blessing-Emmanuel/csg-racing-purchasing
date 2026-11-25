-- =============================================================================
-- No more blocking for overdue delivery proofs.
--
-- People used to be stopped from submitting new requests once they had too
-- many deliveries overdue for proof, unless the Team Principal or admin gave
-- them a 7-day override. That's gone: overdue proofs still show as overdue
-- and still get reminder emails, but nobody is blocked.
--
-- submit_request is the same as before without the block check.
-- =============================================================================

create or replace function public.submit_request(p_request_id uuid)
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

drop function public.override_proof_block(uuid);
drop function public.blocked_members();
drop function public.is_blocked(uuid);
drop table public.proof_overrides;
alter table public.settings drop column overdue_cap;
