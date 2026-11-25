-- =============================================================================
-- CSG Racing Purchasing: core schema
--
-- This migration creates every table, the helper functions that RLS policies
-- use, the audit log and its triggers, and the storage buckets.
--
-- Ground rules (see README for the longer version):
--   * RLS is on for every table. Clients only ever get the columns and rows the
--     policies below allow.
--   * The client never sets a `status` column. Status changes go through the
--     transition functions added in later migrations.
--   * Money is integer pence (bigint).
--   * Nothing that was submitted is ever hard-deleted. Only draft requests,
--     draft claims and to-buy items can be deleted.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Internal helpers live in their own schema, which PostgREST does not expose,
-- so the browser can't call them directly.
create schema if not exists app_private;
grant usage on schema app_private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

-- A member's role. Department heads all share `head` and are told apart by
-- their department. Admin and finance are separate flags on the member.
create type public.member_role as enum ('team_principal', 'supervisor', 'head');

create type public.request_status as enum (
  'draft',
  'submitted',            -- waiting for Team Principal Approval
  'awaiting_supervisor',  -- waiting for Supervisor Approval
  'changes_requested',
  'approved',
  'ordered',              -- shown as "Awaiting proof" once expected arrival has passed
  'delivered',
  'rejected',
  'cancelled',
  'return_requested',
  'returned'
);

create type public.review_stage as enum ('team_principal', 'supervisor');
create type public.review_decision as enum ('approve', 'changes', 'reject');

-- none: normal request. partial: a discount (normal approvals for the part the
-- team pays). full: given free (logged, no approval). sponsor_money: paid from
-- the sponsor's balance (normal approvals).
create type public.sponsorship_type as enum ('none', 'partial', 'full', 'sponsor_money');

create type public.claim_status as enum (
  'draft',
  'submitted',            -- waiting for Team Principal
  'awaiting_supervisor',
  'changes_requested',
  'approved',             -- shown as "Approved to buy" until a receipt is added
  'paid',
  'rejected'
);

create type public.default_sponsorship as enum ('none', 'money', 'partial');
create type public.theme_pref as enum ('light', 'dark', 'system');

-- -----------------------------------------------------------------------------
-- Reference tables
-- -----------------------------------------------------------------------------

create table public.seasons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (name ~ '^\d{4}/\d{2}$'),  -- e.g. 2026/27
  is_current  boolean not null default false,
  created_at  timestamptz not null default now()
);
-- Only one season can be current at a time.
create unique index seasons_one_current on public.seasons (is_current) where is_current;

create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(trim(name)) > 0),
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now()
);

-- One row only. Holds the rules the admin can change.
create table public.settings (
  id                integer primary key default 1 check (id = 1),
  overdue_cap       integer not null default 3 check (overdue_cap >= 1),
  at_risk_days      integer not null default 14 check (at_risk_days >= 0),
  vat_rate_percent  numeric(5,2) not null default 20 check (vat_rate_percent >= 0 and vat_rate_percent < 100),
  updated_at        timestamptz not null default now()
);

create table public.members (
  id                         uuid primary key default gen_random_uuid(),
  -- Set when the person finishes signup. Null means "invited".
  auth_user_id               uuid unique references auth.users (id) on delete set null,
  uni_email                  text not null unique check (uni_email = lower(uni_email)),
  backup_email               text unique check (backup_email = lower(backup_email)),
  backup_email_confirmed_at  timestamptz,
  -- A new backup email waiting for confirmation. The old one keeps working until then.
  pending_backup_email       text check (pending_backup_email = lower(pending_backup_email)),
  full_name                  text,
  role                       public.member_role not null default 'head',
  department_id              uuid references public.departments (id),
  is_admin                   boolean not null default false,
  is_finance                 boolean not null default false,
  active                     boolean not null default true,
  theme                      public.theme_pref not null default 'system',
  tour_completed_at          timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Helper functions used by RLS policies
-- -----------------------------------------------------------------------------

-- The members.id of whoever is calling, or null if they aren't an active member.
-- Every policy builds on this, so inactive members lose all access at once.
create function public.current_member_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.members where auth_user_id = auth.uid() and active
$$;

create function public.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.current_member_id() is not null
$$;

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select is_admin from public.members where auth_user_id = auth.uid() and active), false)
$$;

create function public.is_team_principal()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select role = 'team_principal' from public.members where auth_user_id = auth.uid() and active), false)
$$;

create function public.is_supervisor()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select role = 'supervisor' from public.members where auth_user_id = auth.uid() and active), false)
$$;

create function public.is_finance()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select is_finance from public.members where auth_user_id = auth.uid() and active), false)
$$;

create function public.current_season_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.seasons where is_current
$$;

-- Past seasons are read-only, so most writes check this.
create function public.is_current_season(p_season_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.seasons where id = p_season_id and is_current)
$$;

-- Today's date in the team's time zone.
create function public.london_today()
returns date
language sql stable set search_path = ''
as $$
  select (now() at time zone 'Europe/London')::date
$$;

-- -----------------------------------------------------------------------------
-- Accounts
-- -----------------------------------------------------------------------------

-- Invite links. Only the hash of the token is stored.
create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members (id),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  uuid references public.members (id),
  created_at  timestamptz not null default now()
);

-- Backup-email confirmation links.
create table public.email_confirmations (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members (id),
  email       text not null,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Seven-day overrides of the overdue-proof cap.
create table public.proof_overrides (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members (id),
  granted_by  uuid not null references public.members (id),
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Money: budgets, suppliers and sponsors
-- -----------------------------------------------------------------------------

-- Optional budget per department per season. No row means "no budget set".
create table public.budgets (
  id             uuid primary key default gen_random_uuid(),
  season_id      uuid not null references public.seasons (id),
  department_id  uuid not null references public.departments (id),
  amount_pence   bigint not null check (amount_pence >= 0),
  unique (season_id, department_id)
);

create table public.suppliers (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null check (length(trim(name)) > 0),
  is_sponsor                boolean not null default false,
  default_sponsorship       public.default_sponsorship not null default 'none',
  default_discount_percent  numeric(5,2) check (default_discount_percent > 0 and default_discount_percent <= 100),
  created_by                uuid references public.members (id),
  created_at                timestamptz not null default now()
);
-- "RS Components" and "rs components" are the same supplier.
create unique index suppliers_name_unique on public.suppliers (lower(trim(name)));

-- Numbering: R-001 (requests), C-001 (claims), S-001 (sponsorships). Restarts each season.
create table app_private.ref_counters (
  season_id  uuid not null references public.seasons (id),
  prefix     text not null check (prefix in ('R', 'C', 'S')),
  last_value integer not null default 0,
  primary key (season_id, prefix)
);

create function app_private.next_ref(p_season_id uuid, p_prefix text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_next integer;
begin
  insert into app_private.ref_counters (season_id, prefix, last_value)
  values (p_season_id, p_prefix, 1)
  on conflict (season_id, prefix) do update set last_value = app_private.ref_counters.last_value + 1
  returning last_value into v_next;
  return p_prefix || '-' || lpad(v_next::text, 3, '0');
end;
$$;

-- Money a sponsor has given, which can only be spent with that sponsor.
create table public.sponsor_funds (
  id               uuid primary key default gen_random_uuid(),
  season_id        uuid not null references public.seasons (id),
  ref              text not null,
  supplier_id      uuid not null references public.suppliers (id),
  amount_pence     bigint not null check (amount_pence > 0),
  notes            text not null default '',
  logged_by        uuid not null references public.members (id),
  acknowledged_by  uuid references public.members (id),
  acknowledged_at  timestamptz,
  created_at       timestamptz not null default now(),
  unique (season_id, ref)
);

-- -----------------------------------------------------------------------------
-- Purchase requests
-- -----------------------------------------------------------------------------

create table public.requests (
  id                        uuid primary key default gen_random_uuid(),
  season_id                 uuid not null references public.seasons (id),
  ref                       text,  -- R-001, given on first submit
  title                     text not null default '',
  department_id             uuid references public.departments (id),
  supplier_id               uuid references public.suppliers (id),
  requester_id              uuid not null references public.members (id),
  prices_include_vat        boolean not null default false,
  shipping_included         boolean not null default true,
  shipping_pence            bigint not null default 0 check (shipping_pence >= 0),
  needed_by                 date,
  lead_time_days            integer check (lead_time_days >= 0),
  expected_arrival          date,
  purpose                   text not null default '',
  notes                     text not null default '',
  sponsorship               public.sponsorship_type not null default 'none',
  sponsor_full_value_pence  bigint check (sponsor_full_value_pence >= 0),  -- partial sponsorship: value before discount
  urgent                    boolean not null default false,
  status                    public.request_status not null default 'draft',
  status_before_return      public.request_status,   -- where a declined return goes back to
  changes_requested_stage   public.review_stage,     -- who asked for the changes
  changes_snapshot          text,                    -- hash of items and total when changes were asked for
  -- Calculated by trigger. Never written by the client.
  vat_rate_percent          numeric(5,2) not null default 20,
  subtotal_pence            bigint not null default 0,
  vat_pence                 bigint not null default 0,
  total_pence               bigint not null default 0,
  sponsor_amount_pence      bigint not null default 0,  -- part paid from sponsor money
  budget_amount_pence       bigint not null default 0,  -- part counted against the department budget
  refund_pence              bigint check (refund_pence >= 0),
  order_reference           text,
  ordered_at                timestamptz,
  ordered_by                uuid references public.members (id),
  submitted_at              timestamptz,
  closed_at                 timestamptz,
  overdue_reminded_at       timestamptz,
  carried_over_from         text,  -- e.g. "2026/27 R-014" after a season carry-over
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (season_id, ref)
);
create index requests_season_status on public.requests (season_id, status);
create index requests_requester on public.requests (requester_id);

create table public.request_items (
  id                uuid primary key default gen_random_uuid(),
  request_id        uuid not null references public.requests (id) on delete cascade,
  position          integer not null default 0,
  name              text not null default '',
  quantity          integer not null default 1 check (quantity >= 1),
  unit_price_pence  bigint check (unit_price_pence >= 0),  -- may be blank in a draft
  part_number       text not null default '',
  manufacturer      text not null default '',
  link              text not null default '',
  shipped_from      text not null default '',
  created_at        timestamptz not null default now()
);
create index request_items_request on public.request_items (request_id);

create table public.request_attachments (
  id             uuid primary key default gen_random_uuid(),
  request_id     uuid not null references public.requests (id) on delete cascade,
  storage_path   text not null,
  file_name      text not null,
  content_type   text not null default '',
  size_bytes     bigint not null default 0,
  uploaded_by    uuid not null references public.members (id),
  created_at     timestamptz not null default now()
);

-- Approvals, change requests and rejections, for requests and for claims.
create table public.reviews (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid references public.requests (id),
  claim_id     uuid,  -- foreign key added below, after the claims table
  stage        public.review_stage not null,
  reviewer_id  uuid not null references public.members (id),
  decision     public.review_decision not null,
  comment      text not null default '',
  created_at   timestamptz not null default now(),
  check ((request_id is null) <> (claim_id is null))
);

create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.requests (id),
  author_id   uuid not null references public.members (id),
  body        text not null check (length(trim(body)) > 0),
  created_at  timestamptz not null default now()
);

-- The activity timeline shown on each request. Everyone can read it.
-- (The audit log is the complete record, and only the admin can read that.)
create table public.request_activity (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.requests (id) on delete cascade,
  actor_id    uuid references public.members (id),
  message     text not null,
  comment     text,
  pill        public.request_status,  -- optional status pill shown next to the message
  created_at  timestamptz not null default now()
);
create index request_activity_request on public.request_activity (request_id, created_at);

create table public.delivery_proofs (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.requests (id),
  storage_path  text not null,
  file_name     text not null,
  uploaded_by   uuid not null references public.members (id),
  created_at    timestamptz not null default now(),
  confirmed_by  uuid references public.members (id),
  confirmed_at  timestamptz,
  check (confirmed_by is null or confirmed_by <> uploaded_by)
);

create table public.returns (
  id                uuid primary key default gen_random_uuid(),
  request_id        uuid not null references public.requests (id),
  reason            text not null check (length(trim(reason)) > 0),
  proof_path        text not null,
  proof_file_name   text not null,
  requested_by      uuid not null references public.members (id),
  previous_status   public.request_status not null,
  created_at        timestamptz not null default now(),
  decision          text check (decision in ('approved', 'declined')),
  decided_by        uuid references public.members (id),
  decided_at        timestamptz,
  refund_pence      bigint check (refund_pence >= 0),
  decision_comment  text not null default ''
);

-- -----------------------------------------------------------------------------
-- To-buy list
-- -----------------------------------------------------------------------------

create table public.to_buy_items (
  id                uuid primary key default gen_random_uuid(),
  season_id         uuid not null references public.seasons (id),
  name              text not null check (length(trim(name)) > 0),
  department_id     uuid not null references public.departments (id),
  added_by          uuid not null references public.members (id),
  link              text not null default '',
  quantity          integer check (quantity >= 1),
  unit_price_pence  bigint check (unit_price_pence >= 0),
  part_number       text not null default '',
  manufacturer      text not null default '',
  shipped_from      text not null default '',
  needed_by         date,
  lead_time_days    integer check (lead_time_days >= 0),
  -- Set when the item is turned into a request. The item stays on the list
  -- while that request is a draft, and leaves it once the request is submitted.
  -- If the draft is deleted, the link is cleared and the item is back.
  request_id        uuid references public.requests (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Reimbursement claims
-- -----------------------------------------------------------------------------

create table public.reimbursement_claims (
  id                       uuid primary key default gen_random_uuid(),
  season_id                uuid not null references public.seasons (id),
  ref                      text,  -- C-001, given on first submit
  claimant_id              uuid not null references public.members (id),
  already_bought           boolean not null default true,
  item                     text not null default '',
  department_id            uuid references public.departments (id),
  where_bought             text not null default '',
  price_pence              bigint check (price_pence >= 0),
  price_includes_vat       boolean not null default true,
  bought_on                date,  -- date bought, or the planned date for "about to buy"
  reason                   text not null default '',
  notes                    text not null default '',
  receipt_path             text,
  receipt_name             text,
  status                   public.claim_status not null default 'draft',
  changes_requested_stage  public.review_stage,
  paid_on                  date,
  paid_by                  uuid references public.members (id),
  submitted_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (season_id, ref)
);

alter table public.reviews
  add constraint reviews_claim_fk foreign key (claim_id) references public.reimbursement_claims (id);

-- -----------------------------------------------------------------------------
-- Sponsored items (given free, or at a discount)
-- -----------------------------------------------------------------------------

create table public.sponsored_items (
  id                uuid primary key default gen_random_uuid(),
  season_id         uuid not null references public.seasons (id),
  ref               text not null,  -- S-001
  kind              text not null check (kind in ('full', 'partial')),
  supplier_id       uuid not null references public.suppliers (id),
  department_id     uuid not null references public.departments (id),
  title             text not null check (length(trim(title)) > 0),
  -- For full sponsorship, the item list as it was logged.
  items             jsonb not null default '[]'::jsonb,
  full_value_pence  bigint not null check (full_value_pence >= 0),
  team_paid_pence   bigint not null default 0 check (team_paid_pence >= 0),
  -- For partial sponsorship, the request that pays the team's part.
  request_id        uuid unique references public.requests (id),
  notes             text not null default '',
  logged_by         uuid not null references public.members (id),
  acknowledged_by   uuid references public.members (id),
  acknowledged_at   timestamptz,
  created_at        timestamptz not null default now(),
  unique (season_id, ref),
  check (kind = 'partial' or team_paid_pence = 0)
);

-- -----------------------------------------------------------------------------
-- Audit log (append-only)
-- -----------------------------------------------------------------------------

create table public.audit_log (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  actor_id    uuid references public.members (id),  -- null means the system did it
  action      text not null,                         -- insert / update / delete, or a named action
  table_name  text not null,
  record_id   text,
  ref         text,                                  -- R-001 etc. when there is one
  field       text,
  old_value   text,
  new_value   text,
  details     jsonb
);
create index audit_log_created on public.audit_log (created_at desc);
create index audit_log_actor on public.audit_log (actor_id);

-- Nobody can change or remove audit rows, including the admin and the service role.
create function app_private.audit_log_is_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'The audit log is append-only';
end;
$$;

create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function app_private.audit_log_is_append_only();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function app_private.audit_log_is_append_only();

-- Named actions ("Approved", "Marked ordered") written by the transition functions.
create function app_private.log_action(
  p_action text, p_table text, p_record_id uuid, p_ref text, p_details jsonb default null
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, table_name, record_id, ref, details)
  values (public.current_member_id(), p_action, p_table, p_record_id::text, p_ref, p_details);
$$;

-- Generic row trigger: records inserts and deletes, and one row per changed
-- field on update (field, old value -> new value, who, when).
create function app_private.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor  uuid := public.current_member_id();
  v_old    jsonb;
  v_new    jsonb;
  v_key    text;
  v_id     text;
  v_ref    text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  v_id  := coalesce(v_new ->> 'id', v_old ->> 'id');
  v_ref := coalesce(v_new ->> 'ref', v_old ->> 'ref');

  if tg_op = 'INSERT' then
    insert into public.audit_log (actor_id, action, table_name, record_id, ref, details)
    values (v_actor, 'insert', tg_table_name, v_id, v_ref, v_new);
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (actor_id, action, table_name, record_id, ref, details)
    values (v_actor, 'delete', tg_table_name, v_id, v_ref, v_old);
  else
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key <> 'updated_at' and (v_old -> v_key) is distinct from (v_new -> v_key) then
        insert into public.audit_log (actor_id, action, table_name, record_id, ref, field, old_value, new_value)
        values (v_actor, 'update', tg_table_name, v_id, v_ref, v_key, v_old ->> v_key, v_new ->> v_key);
      end if;
    end loop;
  end if;
  return null;
end;
$$;

-- Keeps updated_at current.
create function app_private.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Attach the audit trigger to every table that holds app data.
do $$
declare
  t text;
begin
  foreach t in array array[
    'seasons', 'departments', 'settings', 'members', 'invites', 'proof_overrides',
    'budgets', 'suppliers', 'sponsor_funds', 'requests', 'request_items',
    'request_attachments', 'reviews', 'comments', 'delivery_proofs', 'returns',
    'to_buy_items', 'reimbursement_claims', 'sponsored_items'
  ] loop
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$I
         for each row execute function app_private.audit_row()', t);
  end loop;

  foreach t in array array['settings', 'members', 'requests', 'to_buy_items', 'reimbursement_claims'] loop
    execute format(
      'create trigger touch_%1$s before update on public.%1$I
         for each row execute function app_private.touch_updated_at()', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Request totals and the sponsor-money split
-- -----------------------------------------------------------------------------

-- How much sponsor money a supplier has left this season, not counting one
-- request (so a request can be compared against "what's left for it").
-- Requests that are approved or further along have used their share.
create function public.sponsor_balance(p_supplier_id uuid, p_season_id uuid, p_exclude_request uuid default null)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select
    coalesce((select sum(amount_pence) from public.sponsor_funds
              where supplier_id = p_supplier_id and season_id = p_season_id), 0)
    - coalesce((select sum(sponsor_amount_pence) from public.requests
                where supplier_id = p_supplier_id and season_id = p_season_id
                  and sponsorship = 'sponsor_money'
                  and status in ('approved', 'ordered', 'delivered', 'return_requested')
                  and id is distinct from p_exclude_request), 0)
$$;

-- Recalculates subtotal, VAT, total and the sponsor/budget split on the row
-- being written. Runs before every update of a request that hasn't been
-- ordered yet. Item changes "touch" the request so this runs.
--
-- VAT: if prices include VAT, it is worked backwards out of the subtotal;
-- otherwise it is added on top. Shipping is added as entered.
create function app_private.calc_request_totals()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_subtotal  bigint;
  v_balance   bigint;
begin
  -- Once ordered (or closed) the figures are frozen.
  if tg_op = 'UPDATE' then
    if old.status not in ('draft', 'submitted', 'awaiting_supervisor', 'changes_requested', 'approved') then
      return new;
    end if;
  end if;

  -- Editable requests pick up the current VAT rate.
  if new.status in ('draft', 'changes_requested') then
    select vat_rate_percent into new.vat_rate_percent from public.settings where id = 1;
  end if;

  select coalesce(sum(quantity * coalesce(unit_price_pence, 0)), 0)
    into v_subtotal
    from public.request_items where request_id = new.id;

  if new.shipping_included then
    new.shipping_pence := 0;
  end if;

  new.subtotal_pence := v_subtotal;
  if new.prices_include_vat then
    new.vat_pence   := round(v_subtotal * new.vat_rate_percent / (100 + new.vat_rate_percent));
    new.total_pence := v_subtotal + new.shipping_pence;
  else
    new.vat_pence   := round(v_subtotal * new.vat_rate_percent / 100);
    new.total_pence := v_subtotal + new.vat_pence + new.shipping_pence;
  end if;

  -- Sponsor money covers what it can; the rest comes from the department budget.
  if new.sponsorship = 'sponsor_money' and new.supplier_id is not null then
    v_balance := greatest(public.sponsor_balance(new.supplier_id, new.season_id, new.id), 0);
    new.sponsor_amount_pence := least(new.total_pence, v_balance);
  else
    new.sponsor_amount_pence := 0;
  end if;
  new.budget_amount_pence := new.total_pence - new.sponsor_amount_pence;

  return new;
end;
$$;

create trigger requests_calc_totals before insert or update on public.requests
  for each row execute function app_private.calc_request_totals();

-- When items change, touch the parent request so its totals are recalculated.
create function app_private.touch_request_from_item()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.requests set updated_at = now()
   where id = coalesce(new.request_id, old.request_id);
  return null;
end;
$$;

create trigger request_items_touch after insert or update or delete on public.request_items
  for each row execute function app_private.touch_request_from_item();

-- -----------------------------------------------------------------------------
-- Display view: adds the derived "Awaiting proof" status and joined names.
-- security_invoker means the caller's RLS still applies.
-- -----------------------------------------------------------------------------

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
  md.name     as requester_department_name
from public.requests r
left join public.departments d on d.id = r.department_id
left join public.suppliers s on s.id = r.supplier_id
join public.members m on m.id = r.requester_id
left join public.departments md on md.id = m.department_id;

-- =============================================================================
-- Row Level Security
-- =============================================================================

-- Start from nothing: Supabase grants everything to anon and authenticated by
-- default. We grant back only what each table needs, column by column where it
-- matters, and let the policies pick the rows.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'seasons', 'departments', 'settings', 'members', 'invites', 'email_confirmations',
    'proof_overrides', 'budgets', 'suppliers', 'sponsor_funds', 'requests', 'request_items',
    'request_attachments', 'reviews', 'comments', 'request_activity', 'delivery_proofs',
    'returns', 'to_buy_items', 'reimbursement_claims', 'sponsored_items', 'audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;
alter table app_private.ref_counters enable row level security;
revoke all on all functions in schema app_private from public;

-- Everyone with access can see everything, except invites, email
-- confirmations and the audit log.
do $$
declare
  t text;
begin
  foreach t in array array[
    'seasons', 'departments', 'settings', 'members', 'proof_overrides', 'budgets',
    'suppliers', 'sponsor_funds', 'requests', 'request_items', 'request_attachments',
    'reviews', 'comments', 'request_activity', 'delivery_proofs', 'returns',
    'to_buy_items', 'reimbursement_claims', 'sponsored_items'
  ] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy "members can read" on public.%I for select to authenticated using (public.is_member())', t);
  end loop;
end;
$$;
grant select on public.requests_view to authenticated;

-- Admin only: invites and the audit log.
grant select on public.invites, public.audit_log to authenticated;
create policy "admin reads invites" on public.invites for select to authenticated using (public.is_admin());
create policy "admin reads audit log" on public.audit_log for select to authenticated using (public.is_admin());
-- email_confirmations: no client access at all (service role only).

-- Audit rows can't be changed by anyone. The service role normally bypasses
-- grants, so take its rights away explicitly too.
revoke update, delete, truncate on public.audit_log from service_role, authenticated, anon;

-- Departments, settings and budgets: the admin edits them.
grant insert (name, sort_order), update (name, sort_order) on public.departments to authenticated;
create policy "admin adds departments" on public.departments for insert to authenticated with check (public.is_admin());
create policy "admin edits departments" on public.departments for update to authenticated using (public.is_admin());

grant update (overdue_cap, at_risk_days, vat_rate_percent) on public.settings to authenticated;
create policy "admin edits settings" on public.settings for update to authenticated using (public.is_admin());

grant insert (season_id, department_id, amount_pence), update (amount_pence), delete on public.budgets to authenticated;
create policy "admin adds budgets" on public.budgets for insert to authenticated
  with check (public.is_admin() and public.is_current_season(season_id));
create policy "admin edits budgets" on public.budgets for update to authenticated
  using (public.is_admin() and public.is_current_season(season_id));
create policy "admin removes budgets" on public.budgets for delete to authenticated
  using (public.is_admin() and public.is_current_season(season_id));

-- Suppliers: anyone can add one (typing a new name on a request does this);
-- only the admin marks sponsors and sets defaults.
grant insert (name) on public.suppliers to authenticated;
grant update (name, is_sponsor, default_sponsorship, default_discount_percent) on public.suppliers to authenticated;
create policy "members add suppliers" on public.suppliers for insert to authenticated with check (public.is_member());
create policy "admin edits suppliers" on public.suppliers for update to authenticated using (public.is_admin());

-- Requests: the requester creates and edits their own, and only while it's a
-- draft or has changes requested. `status`, `ref`, the totals and everything
-- the approvers set are not in the column grants, so they can't be written.
grant insert (
  season_id, title, department_id, supplier_id, prices_include_vat, shipping_included,
  shipping_pence, needed_by, lead_time_days, expected_arrival, purpose, notes, sponsorship,
  sponsor_full_value_pence
) on public.requests to authenticated;
grant update (
  title, department_id, supplier_id, prices_include_vat, shipping_included, shipping_pence,
  needed_by, lead_time_days, expected_arrival, purpose, notes, sponsorship, sponsor_full_value_pence
) on public.requests to authenticated;
grant delete on public.requests to authenticated;

create policy "members create own draft requests" on public.requests for insert to authenticated
  with check (requester_id = public.current_member_id() and status = 'draft'
              and public.is_current_season(season_id));
create policy "requesters edit own editable requests" on public.requests for update to authenticated
  using (requester_id = public.current_member_id() and status in ('draft', 'changes_requested')
         and public.is_current_season(season_id))
  with check (requester_id = public.current_member_id() and status in ('draft', 'changes_requested'));
create policy "requesters delete own drafts" on public.requests for delete to authenticated
  using (requester_id = public.current_member_id() and status = 'draft');

-- requester_id is filled in from the caller, never from the client.
create function app_private.set_requester()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is not null then
    new.requester_id := public.current_member_id();
  end if;
  return new;
end;
$$;
create trigger requests_set_requester before insert on public.requests
  for each row execute function app_private.set_requester();

-- Request items and attachments follow their request.
create function public.can_edit_request(p_request_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.requests r
     where r.id = p_request_id
       and r.requester_id = public.current_member_id()
       and r.status in ('draft', 'changes_requested')
       and public.is_current_season(r.season_id)
  )
$$;

grant insert (request_id, position, name, quantity, unit_price_pence, part_number, manufacturer, link, shipped_from),
      update (position, name, quantity, unit_price_pence, part_number, manufacturer, link, shipped_from),
      delete
  on public.request_items to authenticated;
create policy "requester adds items" on public.request_items for insert to authenticated
  with check (public.can_edit_request(request_id));
create policy "requester edits items" on public.request_items for update to authenticated
  using (public.can_edit_request(request_id));
create policy "requester removes items" on public.request_items for delete to authenticated
  using (public.can_edit_request(request_id));

grant insert (request_id, storage_path, file_name, content_type, size_bytes), delete
  on public.request_attachments to authenticated;
create policy "requester adds attachments" on public.request_attachments for insert to authenticated
  with check (public.can_edit_request(request_id) and uploaded_by = public.current_member_id());
create policy "requester removes attachments" on public.request_attachments for delete to authenticated
  using (public.can_edit_request(request_id));

-- Fill in "who" columns from the caller rather than trusting the client.
create function app_private.set_uploaded_by()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is not null then
    new.uploaded_by := public.current_member_id();
  end if;
  return new;
end;
$$;
create trigger request_attachments_set_uploader before insert on public.request_attachments
  for each row execute function app_private.set_uploaded_by();

-- Comments: anyone can comment; nobody edits or deletes them.
grant insert (request_id, body) on public.comments to authenticated;
create policy "members comment" on public.comments for insert to authenticated
  with check (public.is_member() and author_id = public.current_member_id());

create function app_private.set_author()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is not null then
    new.author_id := public.current_member_id();
  end if;
  return new;
end;
$$;
create trigger comments_set_author before insert on public.comments
  for each row execute function app_private.set_author();

-- To-buy list: anyone adds; you edit your own; you delete your own, and the
-- Team Principal and the admin can delete any.
grant insert (season_id, name, department_id, link, quantity, unit_price_pence, part_number,
              manufacturer, shipped_from, needed_by, lead_time_days),
      update (name, department_id, link, quantity, unit_price_pence, part_number,
              manufacturer, shipped_from, needed_by, lead_time_days),
      delete
  on public.to_buy_items to authenticated;
create policy "members add to-buy items" on public.to_buy_items for insert to authenticated
  with check (public.is_member() and added_by = public.current_member_id()
              and public.is_current_season(season_id));
create policy "members edit own to-buy items" on public.to_buy_items for update to authenticated
  using (added_by = public.current_member_id() and public.is_current_season(season_id));
create policy "delete own to-buy items, or any as TP or admin" on public.to_buy_items for delete to authenticated
  using (public.is_current_season(season_id)
         and (added_by = public.current_member_id() or public.is_team_principal() or public.is_admin()));

create function app_private.set_added_by()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.added_by := public.current_member_id();
  return new;
end;
$$;
create trigger to_buy_items_set_added_by before insert on public.to_buy_items
  for each row when (new.added_by is null)
  execute function app_private.set_added_by();

-- Reimbursement claims: like requests, the claimant edits their own while
-- it's a draft or has changes requested.
grant insert (season_id, already_bought, item, department_id, where_bought, price_pence,
              price_includes_vat, bought_on, reason, notes, receipt_path, receipt_name),
      update (already_bought, item, department_id, where_bought, price_pence,
              price_includes_vat, bought_on, reason, notes, receipt_path, receipt_name),
      delete
  on public.reimbursement_claims to authenticated;
create policy "members create own draft claims" on public.reimbursement_claims for insert to authenticated
  with check (claimant_id = public.current_member_id() and status = 'draft'
              and public.is_current_season(season_id));
create policy "claimants edit own editable claims" on public.reimbursement_claims for update to authenticated
  using (claimant_id = public.current_member_id() and status in ('draft', 'changes_requested')
         and public.is_current_season(season_id))
  with check (claimant_id = public.current_member_id() and status in ('draft', 'changes_requested'));
create policy "claimants delete own draft claims" on public.reimbursement_claims for delete to authenticated
  using (claimant_id = public.current_member_id() and status = 'draft');

create function app_private.set_claimant()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_member_id() is not null then
    new.claimant_id := public.current_member_id();
  end if;
  return new;
end;
$$;
create trigger claims_set_claimant before insert on public.reimbursement_claims
  for each row execute function app_private.set_claimant();

-- Members, reviews, activity, proofs, returns, overrides, sponsor funds and
-- sponsored items are only written by security-definer functions (later
-- migrations) or the service role, so they get no write grants here.

-- Helper functions are callable by signed-in users only.
grant execute on function
  public.current_member_id(), public.is_member(), public.is_admin(), public.is_team_principal(),
  public.is_supervisor(), public.is_finance(), public.current_season_id(),
  public.is_current_season(uuid), public.london_today(), public.sponsor_balance(uuid, uuid, uuid),
  public.can_edit_request(uuid)
to authenticated;

-- =============================================================================
-- Storage: private buckets, read through signed URLs
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('attachments', 'attachments', false, 10485760, array[
     'application/pdf', 'image/png', 'image/jpeg',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('proofs', 'proofs', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/heic']),
  ('receipts', 'receipts', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic']),
  ('returns', 'returns', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "members read app files" on storage.objects for select to authenticated
  using (bucket_id in ('attachments', 'proofs', 'receipts', 'returns') and public.is_member());

create policy "members upload app files" on storage.objects for insert to authenticated
  with check (bucket_id in ('attachments', 'proofs', 'receipts', 'returns') and public.is_member());

-- Only unsent attachments can be removed, by the person who uploaded them.
create policy "uploader removes own attachment files" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and owner_id = auth.uid()::text);

-- Internal helpers are only called by other functions and triggers.
revoke all on all functions in schema app_private from public;
alter default privileges in schema app_private revoke all on functions from public;
