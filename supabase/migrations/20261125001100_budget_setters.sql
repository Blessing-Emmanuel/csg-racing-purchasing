-- =============================================================================
-- Who can set department budgets: the admin, the Team Principal and the
-- Operations Head (the finance flag holder). Done from the dashboard.
-- =============================================================================

create function public.can_set_budgets()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or public.is_team_principal() or public.is_finance()
$$;

revoke all on function public.can_set_budgets() from public, anon;
grant execute on function public.can_set_budgets() to authenticated;

drop policy "admin adds budgets" on public.budgets;
drop policy "admin edits budgets" on public.budgets;
drop policy "admin removes budgets" on public.budgets;

create policy "budget setters add budgets" on public.budgets for insert to authenticated
  with check (public.can_set_budgets() and public.is_current_season(season_id));
create policy "budget setters edit budgets" on public.budgets for update to authenticated
  using (public.can_set_budgets() and public.is_current_season(season_id));
create policy "budget setters remove budgets" on public.budgets for delete to authenticated
  using (public.can_set_budgets() and public.is_current_season(season_id));
