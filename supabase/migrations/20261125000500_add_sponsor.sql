-- =============================================================================
-- "Add new sponsor" on the Sponsorship page.
--
-- Any member can add a sponsor (logging sponsorship doesn't need approval
-- either). It finds the supplier by name, or creates it, and marks it as a
-- sponsor. The change is written to the audit log by the suppliers trigger.
-- The admin can still change the sponsor's defaults under Admin → Suppliers.
-- =============================================================================

create function public.add_sponsor(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  v_id := public.get_or_create_supplier(p_name);
  update public.suppliers set is_sponsor = true where id = v_id and not is_sponsor;
  return v_id;
end;
$$;

revoke all on function public.add_sponsor(text) from public, anon;
grant execute on function public.add_sponsor(text) to authenticated;
