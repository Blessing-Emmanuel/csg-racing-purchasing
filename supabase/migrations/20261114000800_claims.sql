-- =============================================================================
-- Reimbursement claims (spec §11): for when someone paid with their own money.
--
--   draft ─submit─▶ submitted ─TP approves─▶ awaiting_supervisor ─Sup approves─▶ approved ─Sup pays─▶ paid
--   request changes / reject work as for purchase requests.
--
-- Nobody approves their own claim: the Team Principal's go straight to the
-- supervisor; the supervisor's need only Team Principal Approval.
-- An "about to buy" claim can be approved before there's a receipt, but it
-- can't be paid until the receipt is added.
-- =============================================================================

create function app_private.lock_claim(p_claim_id uuid)
returns public.reimbursement_claims
language plpgsql security definer set search_path = ''
as $$
declare
  c public.reimbursement_claims;
begin
  select * into c from public.reimbursement_claims where id = p_claim_id for update;
  if not found then raise exception 'Claim not found'; end if;
  return c;
end;
$$;

create function public.submit_claim(p_claim_id uuid)
returns public.claim_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_me   uuid := public.current_member_id();
  v_role public.member_role;
  c      public.reimbursement_claims;
  v_next public.claim_status;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  c := app_private.lock_claim(p_claim_id);
  if c.claimant_id <> v_me then raise exception 'Only the person who made this claim can submit it' using errcode = '42501'; end if;
  if c.status not in ('draft', 'changes_requested') then raise exception 'This claim has already been submitted'; end if;
  if not public.is_current_season(c.season_id) then raise exception 'Past seasons are read-only'; end if;

  if trim(c.item) = '' then raise exception 'Say what you bought'; end if;
  if c.department_id is null then raise exception 'Pick a department'; end if;
  if trim(c.where_bought) = '' then raise exception 'Say where it was bought'; end if;
  if c.price_pence is null then raise exception 'Add the price'; end if;
  if c.bought_on is null then
    raise exception '%', case when c.already_bought then 'Add the date you bought it' else 'Add the date you plan to buy it' end;
  end if;
  if trim(c.reason) = '' then raise exception 'Say why it was needed and why not through a normal request'; end if;
  if c.already_bought and c.receipt_path is null then raise exception 'Add the receipt'; end if;

  select role into v_role from public.members where id = v_me;
  if v_role = 'team_principal' then
    v_next := 'awaiting_supervisor';
  elsif c.status = 'changes_requested' and c.changes_requested_stage = 'supervisor' then
    v_next := 'awaiting_supervisor';
  else
    v_next := 'submitted';
  end if;

  update public.reimbursement_claims
     set status = v_next, ref = coalesce(ref, app_private.next_ref(season_id, 'C')),
         submitted_at = coalesce(submitted_at, now()), changes_requested_stage = null
   where id = c.id
  returning * into c;
  perform app_private.log_action(case when c.submitted_at < now() then 'Resubmitted claim' else 'Submitted claim' end,
                                 'reimbursement_claims', c.id, c.ref);
  return v_next;
end;
$$;

create function public.review_claim(p_claim_id uuid, p_decision public.review_decision, p_comment text default '')
returns public.claim_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := public.current_member_id();
  c       public.reimbursement_claims;
  v_stage public.review_stage;
  v_next  public.claim_status;
  v_claimant_is_sup boolean;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  c := app_private.lock_claim(p_claim_id);

  if c.status = 'submitted' then
    if not public.is_team_principal() then
      raise exception 'Only the Team Principal can give Team Principal Approval' using errcode = '42501';
    end if;
    v_stage := 'team_principal';
  elsif c.status = 'awaiting_supervisor' then
    if not public.is_supervisor() then
      raise exception 'Only the supervisor can give Supervisor Approval' using errcode = '42501';
    end if;
    v_stage := 'supervisor';
  else
    raise exception 'This claim isn''t waiting for a review';
  end if;
  if c.claimant_id = v_me then raise exception 'You can''t review your own claim' using errcode = '42501'; end if;
  if p_decision in ('changes', 'reject') and trim(coalesce(p_comment, '')) = '' then
    raise exception 'Add a comment saying why';
  end if;

  insert into public.reviews (claim_id, stage, reviewer_id, decision, comment)
  values (c.id, v_stage, v_me, p_decision, trim(coalesce(p_comment, '')));

  v_claimant_is_sup := exists (select 1 from public.members where id = c.claimant_id and role = 'supervisor');
  if p_decision = 'approve' then
    -- The supervisor can't approve their own claim, so it's approved after the TP.
    v_next := case when v_stage = 'team_principal' and not v_claimant_is_sup then 'awaiting_supervisor' else 'approved' end;
    update public.reimbursement_claims set status = v_next where id = c.id;
  elsif p_decision = 'changes' then
    v_next := 'changes_requested';
    update public.reimbursement_claims set status = v_next, changes_requested_stage = v_stage where id = c.id;
  else
    v_next := 'rejected';
    update public.reimbursement_claims set status = v_next where id = c.id;
  end if;

  perform app_private.log_action(
    case p_decision when 'approve' then 'Approved claim' when 'changes' then 'Requested changes on claim' else 'Rejected claim' end
      || case v_stage when 'team_principal' then ' (Team Principal Approval)' else ' (Supervisor Approval)' end,
    'reimbursement_claims', c.id, c.ref, jsonb_build_object('comment', p_comment));
  return v_next;
end;
$$;

-- Adds the receipt to an "about to buy" claim once it's been bought.
create function public.add_claim_receipt(p_claim_id uuid, p_path text, p_name text, p_bought_on date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.reimbursement_claims;
begin
  c := app_private.lock_claim(p_claim_id);
  if c.claimant_id <> public.current_member_id() then
    raise exception 'Only the person who made this claim can add the receipt' using errcode = '42501';
  end if;
  if c.status in ('paid', 'rejected') then raise exception 'This claim is closed'; end if;
  if coalesce(p_path, '') = '' then raise exception 'Choose the receipt file'; end if;
  update public.reimbursement_claims
     set receipt_path = p_path, receipt_name = p_name, already_bought = true,
         bought_on = coalesce(p_bought_on, bought_on)
   where id = c.id;
  perform app_private.log_action('Added receipt to claim', 'reimbursement_claims', c.id, c.ref);
end;
$$;

-- The supervisor pays the claimant back and records the date.
create function public.mark_claim_paid(p_claim_id uuid, p_paid_on date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.reimbursement_claims;
begin
  if not public.is_supervisor() then
    raise exception 'Only the supervisor marks claims paid' using errcode = '42501';
  end if;
  c := app_private.lock_claim(p_claim_id);
  if c.status <> 'approved' then raise exception 'Only approved claims can be paid'; end if;
  if c.receipt_path is null then raise exception 'This claim can''t be paid until the receipt is added'; end if;
  if p_paid_on is null then raise exception 'Add the date it was paid'; end if;
  update public.reimbursement_claims
     set status = 'paid', paid_on = p_paid_on, paid_by = public.current_member_id()
   where id = c.id;
  perform app_private.log_action('Marked claim paid', 'reimbursement_claims', c.id, c.ref, jsonb_build_object('paid_on', p_paid_on));
end;
$$;

revoke all on function
  public.submit_claim(uuid), public.review_claim(uuid, public.review_decision, text),
  public.add_claim_receipt(uuid, text, text, date), public.mark_claim_paid(uuid, date)
from public, anon;
grant execute on function
  public.submit_claim(uuid), public.review_claim(uuid, public.review_decision, text),
  public.add_claim_receipt(uuid, text, text, date), public.mark_claim_paid(uuid, date)
to authenticated;
