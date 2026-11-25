-- =============================================================================
-- Expected arrival is optional when marking a request ordered, and can be
-- cleared later. Requests without one are never counted as overdue for proof.
-- Same functions as before without the "needs a date" checks.
-- =============================================================================

create or replace function public.mark_ordered(p_request_id uuid, p_expected_arrival date, p_order_reference text default '')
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
  update public.requests
     set status = 'ordered', expected_arrival = p_expected_arrival,
         order_reference = nullif(trim(coalesce(p_order_reference, '')), ''),
         ordered_at = now(), ordered_by = public.current_member_id(), overdue_reminded_at = null
   where id = r.id;
  perform app_private.add_activity(r.id,
    'marked it ordered' || coalesce(' · expected arrival ' || to_char(p_expected_arrival, 'FMDD Mon YYYY'), ''), null, 'ordered');
  perform app_private.log_action('Marked ordered', 'requests', r.id, r.ref,
    jsonb_build_object('expected_arrival', p_expected_arrival, 'order_reference', p_order_reference));
end;
$$;

create or replace function public.set_expected_arrival(p_request_id uuid, p_date date)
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
  if r.expected_arrival is not distinct from p_date then return; end if;

  update public.requests set expected_arrival = p_date, overdue_reminded_at = null where id = r.id;
  if r.status <> 'draft' then
    perform app_private.add_activity(r.id,
      'changed the expected arrival from ' || coalesce(to_char(r.expected_arrival, 'FMDD Mon YYYY'), 'not set')
      || ' to ' || coalesce(to_char(p_date, 'FMDD Mon YYYY'), 'not set'));
  end if;
end;
$$;
