-- =============================================================================
-- Ordering, proof of delivery, the overdue-proof cap and returns.
--
--   approved ─supervisor marks ordered─▶ ordered
--   ordered ─photo uploaded, then confirmed by someone else─▶ delivered
--   ordered / delivered ─requester asks for a return─▶ return_requested
--   return_requested ─Team Principal approves─▶ returned (refund recorded)
--                    ─Team Principal declines─▶ back to where it was
--
-- "Awaiting proof" isn't a stored status: it's an ordered request whose
-- expected arrival has passed (see requests_view).
-- =============================================================================

create function public.mark_ordered(p_request_id uuid, p_expected_arrival date, p_order_reference text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  if not public.is_supervisor() then
    raise exception 'Only the supervisor places orders' using errcode = '42501';
  end if;
  r := app_private.lock_request(p_request_id);
  if r.status <> 'approved' then
    raise exception 'Only approved requests can be marked ordered';
  end if;
  if p_expected_arrival is null then
    raise exception 'Add the expected arrival date';
  end if;
  update public.requests
     set status = 'ordered', expected_arrival = p_expected_arrival,
         order_reference = nullif(trim(coalesce(p_order_reference, '')), ''),
         ordered_at = now(), ordered_by = public.current_member_id(), overdue_reminded_at = null
   where id = r.id;
  perform app_private.add_activity(r.id,
    'marked it ordered · expected arrival ' || to_char(p_expected_arrival, 'FMDD Mon YYYY'), null, 'ordered');
  perform app_private.log_action('Marked ordered', 'requests', r.id, r.ref,
    jsonb_build_object('expected_arrival', p_expected_arrival, 'order_reference', p_order_reference));
end;
$$;

-- Anyone can change the expected arrival of an open request. The audit
-- trigger records every change (old value -> new value).
create function public.set_expected_arrival(p_request_id uuid, p_date date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.requests;
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);
  if r.status in ('delivered', 'rejected', 'cancelled', 'returned') then
    raise exception 'This request is closed';
  end if;
  if not public.is_current_season(r.season_id) then raise exception 'Past seasons are read-only'; end if;
  if r.status = 'ordered' and p_date is null then
    raise exception 'An ordered request needs an expected arrival date';
  end if;
  if r.expected_arrival is not distinct from p_date then return; end if;

  update public.requests set expected_arrival = p_date, overdue_reminded_at = null where id = r.id;
  if r.status <> 'draft' then
    perform app_private.add_activity(r.id,
      'changed the expected arrival from ' || coalesce(to_char(r.expected_arrival, 'FMDD Mon YYYY'), 'not set')
      || ' to ' || coalesce(to_char(p_date, 'FMDD Mon YYYY'), 'not set'));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Proof of delivery
-- -----------------------------------------------------------------------------

-- Anyone can upload a photo once something has been ordered. The browser
-- uploads the file to the private `proofs` bucket first, then calls this.
create function public.add_delivery_proof(p_request_id uuid, p_storage_path text, p_file_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r    public.requests;
  v_id uuid;
begin
  if public.current_member_id() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);
  if r.status <> 'ordered' then
    raise exception 'Proof of delivery can only be added once it''s been ordered and before it''s delivered';
  end if;
  if p_storage_path not like r.id::text || '/%' then
    raise exception 'That file isn''t in this request''s folder';
  end if;
  insert into public.delivery_proofs (request_id, storage_path, file_name, uploaded_by)
  values (r.id, p_storage_path, p_file_name, public.current_member_id())
  returning id into v_id;
  perform app_private.add_activity(r.id, 'uploaded a photo as proof of delivery. Someone else needs to confirm it');
  return v_id;
end;
$$;

-- Someone other than the uploader confirms the photo. Only then is the
-- request delivered.
create function public.confirm_delivery_proof(p_proof_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
  p    public.delivery_proofs;
  r    public.requests;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into p from public.delivery_proofs where id = p_proof_id for update;
  if not found then raise exception 'Photo not found'; end if;
  if p.uploaded_by = v_me then
    raise exception 'Someone other than the uploader has to confirm the photo' using errcode = '42501';
  end if;
  if p.confirmed_at is not null then raise exception 'This photo is already confirmed'; end if;
  r := app_private.lock_request(p.request_id);
  if r.status <> 'ordered' then raise exception 'This request isn''t waiting for proof'; end if;

  update public.delivery_proofs set confirmed_by = v_me, confirmed_at = now() where id = p.id;
  update public.requests set status = 'delivered', closed_at = now() where id = r.id;
  perform app_private.add_activity(r.id, 'confirmed the proof of delivery', null, 'delivered');
  perform app_private.log_action('Confirmed proof of delivery', 'requests', r.id, r.ref,
    jsonb_build_object('uploaded_by', p.uploaded_by));
end;
$$;

-- -----------------------------------------------------------------------------
-- The overdue-proof cap: overrides and who is blocked
-- -----------------------------------------------------------------------------

-- The Team Principal or the admin can let a blocked person submit for 7 days.
create function public.override_proof_block(p_member_id uuid)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_until timestamptz := now() + interval '7 days';
begin
  if not (public.is_team_principal() or public.is_admin()) then
    raise exception 'Only the Team Principal or the admin can override the cap' using errcode = '42501';
  end if;
  insert into public.proof_overrides (member_id, granted_by, expires_at)
  values (p_member_id, public.current_member_id(), v_until);
  perform app_private.log_action('Overrode overdue-proof cap for 7 days', 'members', p_member_id, null);
  return v_until;
end;
$$;

-- Everyone at or over the cap, with their overdue requests and any override.
create function public.blocked_members()
returns table (member_id uuid, overdue integer, refs text[], override_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.id,
         public.overdue_count(m.id),
         array(select coalesce(r.ref, r.title) from public.requests r
                where r.requester_id = m.id and r.status = 'ordered'
                  and r.expected_arrival < public.london_today() order by r.expected_arrival),
         (select max(expires_at) from public.proof_overrides o where o.member_id = m.id and o.expires_at > now())
    from public.members m
   where m.active
     and public.is_member()
     and public.overdue_count(m.id) >= (select overdue_cap from public.settings where id = 1)
$$;

-- -----------------------------------------------------------------------------
-- Returns
-- -----------------------------------------------------------------------------

create function public.request_return(p_request_id uuid, p_reason text, p_proof_path text, p_proof_file_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
  r    public.requests;
  v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  r := app_private.lock_request(p_request_id);
  if r.requester_id <> v_me then
    raise exception 'Only the person who made this request can ask for a return' using errcode = '42501';
  end if;
  if r.status not in ('ordered', 'delivered') then
    raise exception 'Returns can only be requested once something has been ordered';
  end if;
  if trim(coalesce(p_reason, '')) = '' then raise exception 'Say why it''s going back'; end if;
  if coalesce(p_proof_path, '') = '' then
    raise exception 'Add proof of the return (a return label or confirmation)';
  end if;
  if p_proof_path not like r.id::text || '/%' then
    raise exception 'That file isn''t in this request''s folder';
  end if;

  insert into public.returns (request_id, reason, proof_path, proof_file_name, requested_by, previous_status)
  values (r.id, trim(p_reason), p_proof_path, p_proof_file_name, v_me, r.status)
  returning id into v_id;
  update public.requests set status = 'return_requested', status_before_return = r.status where id = r.id;
  perform app_private.add_activity(r.id, 'requested a return', trim(p_reason), 'return_requested');
  perform app_private.log_action('Requested return', 'requests', r.id, r.ref);
  return v_id;
end;
$$;

-- The Team Principal approves (recording the refund) or declines. If the
-- Team Principal made the request, the supervisor decides instead.
create function public.decide_return(p_return_id uuid, p_approve boolean, p_refund_pence bigint default null, p_comment text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := public.current_member_id();
  x       public.returns;
  r       public.requests;
  v_tp_own boolean;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into x from public.returns where id = p_return_id for update;
  if not found then raise exception 'Return not found'; end if;
  if x.decision is not null then raise exception 'This return has already been decided'; end if;
  r := app_private.lock_request(x.request_id);
  if r.status <> 'return_requested' then raise exception 'This request isn''t waiting for a return decision'; end if;

  v_tp_own := exists (select 1 from public.members where id = r.requester_id and role = 'team_principal');
  if v_tp_own then
    if not public.is_supervisor() then
      raise exception 'The supervisor decides returns on the Team Principal''s own requests' using errcode = '42501';
    end if;
  elsif not public.is_team_principal() then
    raise exception 'Only the Team Principal can decide returns' using errcode = '42501';
  end if;
  if r.requester_id = v_me then raise exception 'You can''t decide your own return' using errcode = '42501'; end if;

  if p_approve then
    if p_refund_pence is null or p_refund_pence < 0 then raise exception 'Enter the refund amount'; end if;
    if p_refund_pence > r.total_pence then raise exception 'The refund can''t be more than the total'; end if;
    update public.returns set decision = 'approved', decided_by = v_me, decided_at = now(),
                              refund_pence = p_refund_pence, decision_comment = trim(coalesce(p_comment, ''))
     where id = x.id;
    update public.requests set status = 'returned', refund_pence = p_refund_pence, closed_at = now() where id = r.id;
    perform app_private.add_activity(r.id, 'approved the return · refund ' ||
      to_char(p_refund_pence / 100.0, 'FM£999,999,990.00'), p_comment, 'returned');
    perform app_private.log_action('Approved return', 'requests', r.id, r.ref, jsonb_build_object('refund_pence', p_refund_pence));
  else
    update public.returns set decision = 'declined', decided_by = v_me, decided_at = now(),
                              decision_comment = trim(coalesce(p_comment, ''))
     where id = x.id;
    update public.requests set status = x.previous_status, status_before_return = null where id = r.id;
    perform app_private.add_activity(r.id, 'declined the return', p_comment, x.previous_status);
    perform app_private.log_action('Declined return', 'requests', r.id, r.ref);
  end if;
end;
$$;

revoke all on function
  public.mark_ordered(uuid, date, text), public.set_expected_arrival(uuid, date),
  public.add_delivery_proof(uuid, text, text), public.confirm_delivery_proof(uuid),
  public.override_proof_block(uuid), public.blocked_members(),
  public.request_return(uuid, text, text, text), public.decide_return(uuid, boolean, bigint, text)
from public, anon;
grant execute on function
  public.mark_ordered(uuid, date, text), public.set_expected_arrival(uuid, date),
  public.add_delivery_proof(uuid, text, text), public.confirm_delivery_proof(uuid),
  public.override_proof_block(uuid), public.blocked_members(),
  public.request_return(uuid, text, text, text), public.decide_return(uuid, boolean, bigint, text)
to authenticated;
