-- =============================================================================
-- Bank details for reimbursement claims.
--
-- Claims are visible to everyone, but bank details are private, so they live
-- in their own table that only two people can read: the person who made the
-- claim and the Supervisor (who pays it). Nobody can write to it directly;
-- set_claim_bank_details is the only way in. It isn't attached to the audit
-- trigger, so the numbers never reach the audit log: the log only says the
-- details were added or changed.
--
-- They must be for the same account as the card used for the purchase.
-- =============================================================================

create table public.claim_bank_details (
  claim_id        uuid primary key references public.reimbursement_claims (id) on delete cascade,
  account_name    text not null check (length(trim(account_name)) > 0),
  bank_name       text not null check (length(trim(bank_name)) > 0),
  sort_code       text not null check (sort_code ~ '^\d{6}$'),
  account_number  text not null check (account_number ~ '^\d{8}$'),
  updated_at      timestamptz not null default now()
);

alter table public.claim_bank_details enable row level security;
revoke all on public.claim_bank_details from anon, authenticated;
grant select on public.claim_bank_details to authenticated;

create policy "claimant and supervisor read bank details" on public.claim_bank_details for select to authenticated
  using (
    public.is_supervisor()
    or exists (
      select 1 from public.reimbursement_claims c
       where c.id = claim_id and c.claimant_id = public.current_member_id()
    )
  );

-- The claimant sets or updates them while the claim is a draft or has
-- changes requested. Spaces and dashes in the numbers are ignored.
create function public.set_claim_bank_details(
  p_claim_id uuid, p_account_name text, p_bank_name text, p_sort_code text, p_account_number text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.reimbursement_claims;
  v_sort text := regexp_replace(coalesce(p_sort_code, ''), '[\s-]', '', 'g');
  v_acc  text := regexp_replace(coalesce(p_account_number, ''), '[\s-]', '', 'g');
  v_new  boolean;
begin
  select * into c from public.reimbursement_claims where id = p_claim_id;
  if not found or c.claimant_id is distinct from public.current_member_id() then
    raise exception 'Only the person making the claim can add bank details' using errcode = '42501';
  end if;
  if c.status not in ('draft', 'changes_requested') then
    raise exception 'Bank details can''t be changed once the claim is submitted';
  end if;
  if trim(coalesce(p_account_name, '')) = '' then raise exception 'Add the name on the account'; end if;
  if trim(coalesce(p_bank_name, '')) = '' then raise exception 'Add the bank'; end if;
  if v_sort !~ '^\d{6}$' then raise exception 'The sort code should be 6 digits'; end if;
  if v_acc !~ '^\d{8}$' then raise exception 'The account number should be 8 digits'; end if;

  v_new := not exists (select 1 from public.claim_bank_details where claim_id = c.id);
  insert into public.claim_bank_details (claim_id, account_name, bank_name, sort_code, account_number)
  values (c.id, trim(p_account_name), trim(p_bank_name), v_sort, v_acc)
  on conflict (claim_id) do update
     set account_name = excluded.account_name, bank_name = excluded.bank_name,
         sort_code = excluded.sort_code, account_number = excluded.account_number, updated_at = now();

  -- Logged without the details themselves.
  perform app_private.log_action(case when v_new then 'Added bank details' else 'Changed bank details' end,
                                 'reimbursement_claims', c.id, c.ref);
end;
$$;

revoke all on function public.set_claim_bank_details(uuid, text, text, text, text) from public, anon;
grant execute on function public.set_claim_bank_details(uuid, text, text, text, text) to authenticated;
