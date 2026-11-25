-- =============================================================================
-- Request form helpers.
-- =============================================================================

-- The supplier box is a type-ahead: picking a name used before reuses that
-- supplier, and typing a new one creates it (it then shows in Admin →
-- Suppliers). Names match ignoring case and surrounding spaces.
create function public.get_or_create_supplier(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := regexp_replace(trim(p_name), '\s+', ' ', 'g');
  v_id   uuid;
begin
  if public.current_member_id() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'Enter a supplier';
  end if;
  select id into v_id from public.suppliers where lower(name) = lower(v_name);
  if v_id is null then
    insert into public.suppliers (name, created_by) values (v_name, public.current_member_id())
    on conflict do nothing
    returning id into v_id;
    -- Someone else added the same name at the same moment.
    if v_id is null then
      select id into v_id from public.suppliers where lower(name) = lower(v_name);
    end if;
  end if;
  return v_id;
end;
$$;

revoke all on function public.get_or_create_supplier(text) from public, anon;
grant execute on function public.get_or_create_supplier(text) to authenticated;
