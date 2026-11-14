-- =============================================================================
-- Local development seed. Runs on `supabase start` and `supabase db reset`.
-- Never run this against the live project.
--
-- Every test user's password is:  password1234
-- Names are placeholders by role. Never put real people's names here.
-- =============================================================================

-- Seasons: the current one and last year's (read-only).
insert into public.seasons (id, name, is_current) values
  ('00000000-0000-0000-0000-000000002526', '2025/26', false),
  ('00000000-0000-0000-0000-000000002627', '2026/27', true);

insert into public.departments (id, name, sort_order) values
  ('00000000-0000-0000-0000-0000000000d1', 'Electrical', 10),
  ('00000000-0000-0000-0000-0000000000d2', 'Mechanical', 20),
  ('00000000-0000-0000-0000-0000000000d3', 'Powertrain', 30),
  ('00000000-0000-0000-0000-0000000000d4', 'Operations', 40),
  ('00000000-0000-0000-0000-0000000000d5', 'Team-wide', 50);

insert into public.settings (id) values (1);

-- -----------------------------------------------------------------------------
-- Placeholder users. Each needs an auth.users row, an auth.identities row and
-- a members row.
-- -----------------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('00000000-0000-0000-0000-00000000a001'::uuid, 'admin@example.test',       'Test Admin',            'head'::public.member_role,  '00000000-0000-0000-0000-0000000000d1'::uuid, true,  false),
      ('00000000-0000-0000-0000-00000000a002'::uuid, 'principal@example.test',   'Test Team Principal',   'team_principal',            null,                                        false, false),
      ('00000000-0000-0000-0000-00000000a003'::uuid, 'supervisor@example.test',  'Test Supervisor',       'supervisor',                null,                                        false, false),
      ('00000000-0000-0000-0000-00000000a004'::uuid, 'mechanical@example.test',  'Test Mechanical Head',  'head',                      '00000000-0000-0000-0000-0000000000d2'::uuid, false, false),
      ('00000000-0000-0000-0000-00000000a005'::uuid, 'operations@example.test',  'Test Operations Head',  'head',                      '00000000-0000-0000-0000-0000000000d4'::uuid, false, true),
      ('00000000-0000-0000-0000-00000000a006'::uuid, 'powertrain@example.test',  'Test Powertrain Head',  'head',                      '00000000-0000-0000-0000-0000000000d3'::uuid, false, false)
    ) as t(id, email, full_name, role, department_id, is_admin, is_finance)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('password1234', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      '', '', '', '', '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text, 'email',
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
            now(), now(), now());

    insert into public.members (
      id, auth_user_id, uni_email, backup_email, backup_email_confirmed_at, full_name,
      role, department_id, is_admin, is_finance, tour_completed_at
    ) values (
      u.id, u.id, u.email, replace(u.email, '@example.test', '.backup@example.test'), now(), u.full_name,
      u.role, u.department_id, u.is_admin, u.is_finance, now()
    );
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Sample reference data
-- -----------------------------------------------------------------------------

-- Budgets for the current season (Team-wide has none, so it shows spend only).
insert into public.budgets (season_id, department_id, amount_pence) values
  ('00000000-0000-0000-0000-000000002627', '00000000-0000-0000-0000-0000000000d1', 300000),
  ('00000000-0000-0000-0000-000000002627', '00000000-0000-0000-0000-0000000000d2', 250000),
  ('00000000-0000-0000-0000-000000002627', '00000000-0000-0000-0000-0000000000d3', 150000),
  ('00000000-0000-0000-0000-000000002627', '00000000-0000-0000-0000-0000000000d4', 100000);

insert into public.suppliers (id, name, is_sponsor, default_sponsorship, default_discount_percent) values
  ('00000000-0000-0000-0000-0000000000f1', 'RS Components', false, 'none', null),
  ('00000000-0000-0000-0000-0000000000f2', 'PCBWay', false, 'none', null),
  ('00000000-0000-0000-0000-0000000000f3', 'The Pi Hut', false, 'none', null),
  ('00000000-0000-0000-0000-0000000000f4', 'Example Sponsor Ltd', true, 'money', null),
  ('00000000-0000-0000-0000-0000000000f5', 'Sample Discount Supplies', true, 'partial', 25);

insert into public.sponsor_funds (season_id, ref, supplier_id, amount_pence, notes, logged_by, acknowledged_by, acknowledged_at)
values ('00000000-0000-0000-0000-000000002627', 'S-001', '00000000-0000-0000-0000-0000000000f4', 50000,
        'Sample sponsor credit', '00000000-0000-0000-0000-00000000a001',
        '00000000-0000-0000-0000-00000000a005', now());
insert into app_private.ref_counters (season_id, prefix, last_value)
values ('00000000-0000-0000-0000-000000002627', 'S', 1);

-- A few things on the to-buy list.
insert into public.to_buy_items (season_id, name, department_id, added_by, quantity, unit_price_pence, link, needed_by, lead_time_days) values
  ('00000000-0000-0000-0000-000000002627', 'CAN controllers', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000a001', 6, 285, 'https://example.com/can', current_date + 21, 7),
  ('00000000-0000-0000-0000-000000002627', 'Heat shrink kit', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000a001', null, null, '', null, null),
  ('00000000-0000-0000-0000-000000002627', 'Rod ends M10', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000a004', 8, null, 'https://example.com/rod-ends', current_date + 30, 7),
  ('00000000-0000-0000-0000-000000002627', 'Cable ties 200 mm', '00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-00000000a003', null, null, '', null, null);
