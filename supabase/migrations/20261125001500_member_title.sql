-- =============================================================================
-- Optional job titles, e.g. "Chassis Lead" for someone in Mechanical who
-- isn't the department head. Shown instead of "Mechanical Head" wherever a
-- person's role is shown. Approvals don't change: every request still goes
-- Team Principal → Supervisor, whoever makes it. Set by the admin.
-- =============================================================================

alter table public.members add column title text check (title is null or length(title) between 1 and 40);

create function public.admin_set_member_title(p_member_id uuid, p_title text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can change job titles' using errcode = '42501'; end if;
  update public.members set title = nullif(trim(coalesce(p_title, '')), '') where id = p_member_id;
end;
$$;

revoke all on function public.admin_set_member_title(uuid, text) from public, anon;
grant execute on function public.admin_set_member_title(uuid, text) to authenticated;

-- requests_view gains the requester's title (added at the end).
drop view public.requests_view;
create view public.requests_view with (security_invoker = true) as
select
  r.*,
  case
    when r.status = 'ordered' and r.expected_arrival is not null and r.expected_arrival < public.london_today()
      then 'awaiting_proof'
    else r.status::text
  end as display_status,
  case
    when r.needed_by is not null and r.lead_time_days is not null then r.needed_by - r.lead_time_days
  end as order_by,
  d.name  as department_name,
  s.name  as supplier_name,
  m.full_name as requester_name,
  m.role      as requester_role,
  md.name     as requester_department_name,
  m.title     as requester_title
from public.requests r
left join public.departments d on d.id = r.department_id
left join public.suppliers s on s.id = r.supplier_id
join public.members m on m.id = r.requester_id
left join public.departments md on md.id = m.department_id;

grant select on public.requests_view to authenticated;
