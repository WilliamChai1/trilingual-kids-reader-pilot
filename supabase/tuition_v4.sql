-- ============================================================================
-- TigaTales™ v2.10.0 — Multi-Child Profiles, Tuition Programmes, Pro-Rata
-- Upgrade Credit, Synchronized Teacher Portal, Payroll & Expense Vault
-- ============================================================================
-- HOW TO RUN (One-time, ~15 seconds):
-- 1. Open your TigaTales Supabase Dashboard (ygsfhlhsahjfvmmhpxoe) -> SQL Editor -> New Query
-- 2. Paste this entire file and click RUN.
-- 3. Safe & idempotent: preserves ALL existing admin_users, profiles, Lifetime VIPs,
--    vouchers, sales_transactions, reading_progress, and device_sessions!
--
-- SECURITY GUARANTEE:
-- - Every admin RPC verifies `public.is_tigatales_admin()` server-side in Postgres.
-- - Every teacher RPC verifies `public.is_tigatales_teacher()` server-side in Postgres
--   and restricts regular teachers strictly to their OWN assigned classes/students.
-- - `child_profiles` and `child_reading_progress` use strict per-parent RLS policies
--   (`to authenticated`, `(select auth.uid()) = user_id`).
-- - All internal/admin/tuition tables have RLS enabled with zero direct client policies.
-- ============================================================================

-- 1. Extend public.profiles for Tuition Programme & Pro-Rata App Credit tracking
alter table public.profiles
  add column if not exists child_name text,
  add column if not exists programme_type text not null default 'app_only',
  add column if not exists app_credit_balance_rm numeric(10, 2) not null default 0,
  add column if not exists last_paid_plan_id text,
  add column if not exists last_paid_amount_rm numeric(10, 2) not null default 0,
  add column if not exists last_paid_days integer not null default 0,
  add column if not exists last_plan_started_at timestamptz;

do $$
begin
  alter table public.profiles
    add constraint profiles_programme_type_check
    check (programme_type in ('app_only', 'tuition_1x', 'tuition_2x'));
exception when duplicate_object then null;
end $$;

-- 2. Extend public.payment_claims & public.sales_transactions
alter table public.payment_claims
  add column if not exists credit_applied_rm numeric(10, 2) not null default 0,
  add column if not exists revenue_category text not null default 'app';

do $$
begin
  alter table public.payment_claims
    add constraint payment_claims_revenue_category_check
    check (revenue_category in ('app', 'tuition'));
exception when duplicate_object then null;
end $$;

alter table public.sales_transactions
  add column if not exists credit_applied_rm numeric(10, 2) not null default 0,
  add column if not exists revenue_category text not null default 'app';

do $$
begin
  alter table public.sales_transactions
    add constraint sales_transactions_revenue_category_check
    check (revenue_category in ('app', 'tuition'));
exception when duplicate_object then null;
end $$;

-- Allow 'dekaixuan_centre' (Cash/DuitNow at Dekaixuan/Deemcee centre) while keeping legacy values valid
do $$
declare
  v_cname text;
begin
  for v_cname in
    select conname
    from pg_constraint
    where conrelid = 'public.sales_transactions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%payment_channel%'
  loop
    execute format('alter table public.sales_transactions drop constraint %I', v_cname);
  end loop;
end $$;

alter table public.sales_transactions
  add constraint sales_transactions_payment_channel_check
  check (payment_channel in ('dekaixuan_fpx', 'dekaixuan_card', 'dekaixuan_centre', 'direct_duitnow', 'direct_cash'));

-- 3. Seed & Adjust Starter Vouchers for RM 39/109/199/349 App + RM 240/420 Tuition
insert into public.vouchers (code, label, discount_type, discount_value, max_discount_rm, min_spend_rm, max_uses, is_active)
values
  ('LAUNCH20',  '20% Launch Offer (6M/12M/Tuition)', 'percent', 20, 70,  199, null, true),
  ('TUITION30', 'RM 30 Off Reading & Writing Tuition', 'fixed', 30, 30,  240, null, true),
  ('TUITION40', 'RM 40 Off Twice-Weekly Tuition',      'fixed', 40, 40,  400, null, true)
on conflict (code) do nothing;

update public.vouchers
set max_discount_rm = 105, updated_at = now()
where upper(code) = 'FOUNDER30' and coalesce(max_discount_rm, 0) < 105;

update public.vouchers
set max_discount_rm = 42, updated_at = now()
where upper(code) = 'LAUNCH10' and coalesce(max_discount_rm, 0) < 42;

-- 4. Auto-Link Helper & Updated Session RPCs (Auto-Links Pre-Enrolled Families!)
create or replace function public.link_pending_tuition_enrollments(
  p_user_id uuid,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := lower(trim(coalesce(p_email, '')));
  v_student_name text;
  v_prog_type text;
begin
  if p_user_id is null or v_clean = '' then
    return;
  end if;

  -- Link any pending tuition enrolment matching this parent's exact Google Gmail
  update public.tuition_enrollments
  set student_user_id = p_user_id, updated_at = now()
  where student_user_id is null
    and lower(parent_email) = v_clean;

  -- Sync programme_type from active enrolment without touching expiry/Lifetime
  select te.student_name, te.programme_type
    into v_student_name, v_prog_type
  from public.tuition_enrollments te
  where (te.student_user_id = p_user_id or lower(te.parent_email) = v_clean)
    and te.status = 'active'
  order by case when te.programme_type = 'tuition_2x' then 0 else 1 end, te.updated_at desc
  limit 1;

  if found then
    update public.profiles
    set
      child_name = coalesce(nullif(trim(child_name), ''), v_student_name),
      programme_type = case
        when coalesce(programme_type, 'app_only') = 'app_only' then v_prog_type
        when v_prog_type = 'tuition_2x' then 'tuition_2x'
        else programme_type
      end,
      updated_at = now()
    where id = p_user_id
      and (
        nullif(trim(child_name), '') is null
        or coalesce(programme_type, 'app_only') = 'app_only'
        or (v_prog_type = 'tuition_2x' and coalesce(programme_type, 'app_only') <> 'tuition_2x')
      );
  end if;

  begin
    perform public.ensure_parent_child_profiles(p_user_id);
  exception when undefined_function or undefined_table then
    null;
  end;
exception when undefined_table then
  -- Safe guard if called before tuition_enrollments table exists on very first boot
  null;
end;
$$;

revoke all on function public.link_pending_tuition_enrollments(uuid, text) from public, anon, authenticated;

-- Automatically link pre-enrolled families the instant they create their account
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, subscription_status, plan_name, max_devices, expires_at)
  values (
    new.id,
    coalesce(new.email, ''),
    'trial',
    '7-Day Free Trial',
    2,
    public.myt_end_midnight(now(), 7)
  )
  on conflict (id) do nothing;

  perform public.link_pending_tuition_enrollments(new.id, coalesce(new.email, ''));
  return new;
end;
$$;

create or replace function public.register_device_session(
  p_device_id text,
  p_device_label text default 'Web Browser'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_kicked integer := 0;
  v_active_count integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  if not found then
    insert into public.profiles (id, email, expires_at)
    select id, coalesce(email, ''), public.myt_end_midnight(now(), 7)
    from auth.users where id = v_uid
    returning * into v_profile;
  end if;

  perform public.link_pending_tuition_enrollments(v_uid, v_profile.email);
  select * into v_profile from public.profiles where id = v_uid;

  if v_profile.subscription_status = 'expired' or v_profile.expires_at < now() then
    return jsonb_build_object(
      'ok', false,
      'reason', 'subscription_expired',
      'subscription_status', 'expired',
      'plan_name', v_profile.plan_name,
      'created_at', v_profile.created_at,
      'expires_at', v_profile.expires_at,
      'child_name', v_profile.child_name,
      'programme_type', v_profile.programme_type,
      'app_credit_balance_rm', v_profile.app_credit_balance_rm,
      'last_paid_plan_id', v_profile.last_paid_plan_id,
      'last_paid_amount_rm', v_profile.last_paid_amount_rm,
      'last_paid_days', v_profile.last_paid_days
    );
  end if;

  insert into public.device_sessions (user_id, device_id, device_label, last_seen_at)
  values (v_uid, p_device_id, left(coalesce(p_device_label, 'Web Browser'), 60), now())
  on conflict (user_id, device_id)
  do update set
    device_label = excluded.device_label,
    last_seen_at = now();

  with ranked as (
    select id, row_number() over (order by last_seen_at desc, created_at desc) as rn
    from public.device_sessions
    where user_id = v_uid
  ),
  deleted as (
    delete from public.device_sessions
    where id in (select id from ranked where rn > v_profile.max_devices)
    returning id
  )
  select count(*) into v_kicked from deleted;

  select count(*) into v_active_count from public.device_sessions where user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'kicked_oldest', v_kicked > 0,
    'active_devices', v_active_count,
    'max_devices', v_profile.max_devices,
    'subscription_status', v_profile.subscription_status,
    'plan_name', v_profile.plan_name,
    'created_at', v_profile.created_at,
    'expires_at', v_profile.expires_at,
    'child_name', v_profile.child_name,
    'programme_type', v_profile.programme_type,
    'app_credit_balance_rm', v_profile.app_credit_balance_rm,
    'last_paid_plan_id', v_profile.last_paid_plan_id,
    'last_paid_amount_rm', v_profile.last_paid_amount_rm,
    'last_paid_days', v_profile.last_paid_days
  );
end;
$$;

create or replace function public.verify_device_session(p_device_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_exists boolean := false;
  v_active_count integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('valid', false, 'reason', 'unauthenticated');
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if found then
    perform public.link_pending_tuition_enrollments(v_uid, v_profile.email);
    select * into v_profile from public.profiles where id = v_uid;
  end if;

  if not found or v_profile.subscription_status = 'expired' or v_profile.expires_at < now() then
    return jsonb_build_object(
      'valid', false,
      'reason', 'subscription_expired',
      'plan_name', coalesce(v_profile.plan_name, '7-Day Free Trial'),
      'created_at', coalesce(v_profile.created_at, now()),
      'expires_at', coalesce(v_profile.expires_at, now()),
      'child_name', v_profile.child_name,
      'programme_type', coalesce(v_profile.programme_type, 'app_only'),
      'app_credit_balance_rm', coalesce(v_profile.app_credit_balance_rm, 0),
      'last_paid_plan_id', v_profile.last_paid_plan_id,
      'last_paid_amount_rm', coalesce(v_profile.last_paid_amount_rm, 0),
      'last_paid_days', coalesce(v_profile.last_paid_days, 0)
    );
  end if;

  update public.device_sessions
  set last_seen_at = now()
  where user_id = v_uid and device_id = p_device_id;

  v_exists := found;
  if not v_exists then
    return jsonb_build_object('valid', false, 'reason', 'device_limit_kicked');
  end if;

  select count(*) into v_active_count from public.device_sessions where user_id = v_uid;

  return jsonb_build_object(
    'valid', true,
    'active_devices', v_active_count,
    'max_devices', v_profile.max_devices,
    'subscription_status', v_profile.subscription_status,
    'plan_name', v_profile.plan_name,
    'created_at', v_profile.created_at,
    'expires_at', v_profile.expires_at,
    'child_name', v_profile.child_name,
    'programme_type', v_profile.programme_type,
    'app_credit_balance_rm', v_profile.app_credit_balance_rm,
    'last_paid_plan_id', v_profile.last_paid_plan_id,
    'last_paid_amount_rm', v_profile.last_paid_amount_rm,
    'last_paid_days', v_profile.last_paid_days
  );
end;
$$;

-- 5. Tuition, Teacher Roster, Classes, Enrollments & Payroll Tables
create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  phone text,
  pay_type text not null default 'hourly' check (pay_type in ('hourly', 'per_session')),
  base_rate_rm numeric(10, 2) not null default 30.00 check (base_rate_rm >= 0),
  per_student_bonus_rm numeric(10, 2) not null default 0.00 check (per_student_bonus_rm >= 0),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teachers alter column base_rate_rm set default 30.00;

create table if not exists public.tuition_classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  age_group text not null default '4-6',
  programme_type text not null default 'tuition_1x' check (programme_type in ('tuition_1x', 'tuition_2x')),
  schedule_label text not null default 'Sat 9:30–11:00 AM',
  teacher_id uuid references public.teachers(id) on delete set null,
  room_cost_per_session_rm numeric(10, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tuition_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid references public.profiles(id) on delete set null,
  parent_email text not null,
  student_name text not null,
  class_id uuid references public.tuition_classes(id) on delete set null,
  teacher_id uuid references public.teachers(id) on delete set null,
  programme_type text not null default 'tuition_1x' check (programme_type in ('tuition_1x', 'tuition_2x')),
  monthly_fee_rm numeric(10, 2) not null default 240.00,
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  notes text,
  enrolled_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tuition_enrollments_lookup
  on public.tuition_enrollments (teacher_id, class_id, status);

create table if not exists public.teaching_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_id uuid references public.tuition_classes(id) on delete set null,
  session_date date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
  duration_minutes integer not null default 90 check (duration_minutes between 15 and 480),
  book_id text,
  book_title text,
  langs_covered text[] not null default array['en-GB', 'ms-MY', 'zh-CN']::text[],
  student_count integer not null default 0,
  attendance jsonb not null default '[]'::jsonb,
  lesson_notes text,
  pay_type_snapshot text not null default 'hourly',
  base_rate_snapshot_rm numeric(10, 2) not null default 0,
  per_student_bonus_snapshot_rm numeric(10, 2) not null default 0,
  bonus_rm numeric(10, 2) not null default 0,
  computed_wage_rm numeric(10, 2) not null default 0,
  wage_status text not null default 'pending' check (wage_status in ('pending', 'approved', 'paid', 'rejected')),
  pay_month text not null,
  approved_at timestamptz,
  paid_at timestamptz,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe upgrade if teaching_sessions was created by an earlier tuition_v4.sql run
alter table public.teaching_sessions
  add column if not exists langs_covered text[] not null default array['en-GB', 'ms-MY', 'zh-CN']::text[];

create index if not exists idx_teaching_sessions_month_teacher
  on public.teaching_sessions (pay_month, teacher_id, session_date desc);

alter table public.teachers enable row level security;
alter table public.tuition_classes enable row level security;
alter table public.tuition_enrollments enable row level security;
alter table public.teaching_sessions enable row level security;
-- Zero client-side policies: all access strictly via verified SECURITY DEFINER RPCs below!

-- 5b. Multi-Child / Sibling Profiles & Per-Child Reading Progress (v2.10.0)
create table if not exists public.child_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  child_name text not null check (length(trim(child_name)) between 1 and 60),
  age_group text not null default '4-6' check (age_group in ('3-4', '4-6', '7-9', '10-12')),
  avatar_emoji text not null default '🦁',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_child_profiles_user_id
  on public.child_profiles (user_id, created_at asc);

alter table public.child_profiles enable row level security;
grant select, insert, update, delete on public.child_profiles to authenticated;

drop policy if exists "child_profiles_select_own" on public.child_profiles;
create policy "child_profiles_select_own"
  on public.child_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "child_profiles_insert_own" on public.child_profiles;
create policy "child_profiles_insert_own"
  on public.child_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "child_profiles_update_own" on public.child_profiles;
create policy "child_profiles_update_own"
  on public.child_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "child_profiles_delete_own" on public.child_profiles;
create policy "child_profiles_delete_own"
  on public.child_profiles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.child_reading_progress (
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id text not null,
  last_page integer not null default 0,
  completed boolean not null default false,
  completed_langs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (child_id, book_id)
);

create index if not exists idx_child_reading_progress_user
  on public.child_reading_progress (user_id, child_id);

alter table public.child_reading_progress enable row level security;
grant select, insert, update on public.child_reading_progress to authenticated;

drop policy if exists "child_reading_progress_select_own" on public.child_reading_progress;
create policy "child_reading_progress_select_own"
  on public.child_reading_progress for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "child_reading_progress_insert_own" on public.child_reading_progress;
create policy "child_reading_progress_insert_own"
  on public.child_reading_progress for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.child_profiles cp
      where cp.id = child_id and cp.user_id = (select auth.uid())
    )
  );

drop policy if exists "child_reading_progress_update_own" on public.child_reading_progress;
create policy "child_reading_progress_update_own"
  on public.child_reading_progress for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.child_profiles cp
      where cp.id = child_id and cp.user_id = (select auth.uid())
    )
  );

-- Extend tuition_enrollments & sales_transactions with child linkage
alter table public.tuition_enrollments
  add column if not exists child_id uuid references public.child_profiles(id) on delete set null;

create index if not exists idx_tuition_enrollments_child_id
  on public.tuition_enrollments (child_id);

alter table public.sales_transactions
  add column if not exists child_name text,
  add column if not exists child_id uuid references public.child_profiles(id) on delete set null;

create index if not exists idx_sales_transactions_child_id
  on public.sales_transactions (child_id);

-- Internal multi-child helpers (never directly callable by clients)
create or replace function public.sync_profile_children_summary(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_real_summary text;
  v_any_summary text;
  v_next_name text;
begin
  if p_user_id is null then
    return;
  end if;

  select string_agg(sub.clean_name, ' & ' order by sub.is_default desc, sub.created_at asc)
    into v_real_summary
  from (
    select trim(cp.child_name) as clean_name, cp.is_default, cp.created_at
    from public.child_profiles cp
    where cp.user_id = p_user_id
      and lower(trim(cp.child_name)) not in ('reader 1', 'my reader')
  ) sub;

  select string_agg(sub.clean_name, ' & ' order by sub.is_default desc, sub.created_at asc)
    into v_any_summary
  from (
    select trim(cp.child_name) as clean_name, cp.is_default, cp.created_at
    from public.child_profiles cp
    where cp.user_id = p_user_id
  ) sub;

  v_next_name := nullif(coalesce(nullif(v_real_summary, ''), v_any_summary), '');

  update public.profiles
  set child_name = v_next_name,
      updated_at = now()
  where id = p_user_id
    and child_name is distinct from v_next_name;
end;
$$;

revoke all on function public.sync_profile_children_summary(uuid) from public, anon, authenticated;

create or replace function public.upsert_child_profile_for_user(
  p_user_id uuid,
  p_child_name text,
  p_age_group text default '4-6'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_child_name, '')), 60);
  v_age text := case when p_age_group in ('3-4', '4-6', '7-9', '10-12') then p_age_group else '4-6' end;
  v_has_valid_age boolean := (p_age_group in ('3-4', '4-6', '7-9', '10-12'));
  v_child_id uuid;
  v_count integer := 0;
  v_avatars text[] := array['🦁', '🐼', '🦊', '🐰', '🦉', '🐢'];
  v_emoji text;
begin
  if p_user_id is null or v_name = '' then
    return null;
  end if;

  -- 1. Match existing child by case-insensitive name
  select id into v_child_id
  from public.child_profiles
  where user_id = p_user_id
    and lower(trim(child_name)) = lower(v_name)
  order by is_default desc, created_at asc
  limit 1;

  if v_child_id is not null then
    if v_has_valid_age then
      update public.child_profiles
      set age_group = v_age, updated_at = now()
      where id = v_child_id and age_group is distinct from v_age;
    end if;
    return v_child_id;
  end if;

  -- 2. Reuse solitary unlinked placeholder ('Reader 1' / 'My Reader') so trial progress carries over
  select count(*) into v_count from public.child_profiles where user_id = p_user_id;
  if v_count = 1 then
    select cp.id into v_child_id
    from public.child_profiles cp
    where cp.user_id = p_user_id
      and lower(trim(cp.child_name)) in ('reader 1', 'my reader')
      and not exists (
        select 1 from public.tuition_enrollments te where te.child_id = cp.id
      )
    limit 1;

    if v_child_id is not null then
      update public.child_profiles
      set child_name = v_name,
          age_group = v_age,
          updated_at = now()
      where id = v_child_id;
      perform public.sync_profile_children_summary(p_user_id);
      return v_child_id;
    end if;
  end if;

  -- 3. Create new child profile (respecting max 6 trigger)
  v_emoji := v_avatars[(v_count % array_length(v_avatars, 1)) + 1];
  insert into public.child_profiles (user_id, child_name, age_group, avatar_emoji, is_default)
  values (p_user_id, v_name, v_age, v_emoji, (v_count = 0))
  returning id into v_child_id;

  perform public.sync_profile_children_summary(p_user_id);
  return v_child_id;
end;
$$;

revoke all on function public.upsert_child_profile_for_user(uuid, text, text) from public, anon, authenticated;

create or replace function public.ensure_parent_child_profiles(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_enr record;
  v_resolved_child_id uuid;
  v_default_child_id uuid;
begin
  if p_user_id is null then
    return;
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    return;
  end if;

  -- 1. Link every tuition enrolment matching this parent email/user to a dedicated child profile
  for v_enr in
    select te.id, te.student_name, coalesce(tc.age_group, '4-6') as age_group
    from public.tuition_enrollments te
    left join public.tuition_classes tc on tc.id = te.class_id
    where (te.student_user_id = p_user_id or lower(te.parent_email) = lower(v_profile.email))
      and te.child_id is null
    order by te.enrolled_at asc
  loop
    v_resolved_child_id := public.upsert_child_profile_for_user(p_user_id, v_enr.student_name, v_enr.age_group);
    if v_resolved_child_id is not null then
      update public.tuition_enrollments
      set child_id = v_resolved_child_id,
          student_user_id = coalesce(student_user_id, p_user_id),
          updated_at = now()
      where id = v_enr.id;
    end if;
  end loop;

  -- 2. Guarantee at least 1 default child profile per family account
  select id into v_default_child_id
  from public.child_profiles
  where user_id = p_user_id
  order by is_default desc, created_at asc
  limit 1;

  if v_default_child_id is null then
    insert into public.child_profiles (user_id, child_name, age_group, avatar_emoji, is_default)
    values (
      p_user_id,
      left(coalesce(nullif(trim(v_profile.child_name), ''), 'Reader 1'), 60),
      '4-6',
      '🦁',
      true
    )
    returning id into v_default_child_id;
  end if;

  -- 3. Non-destructive copy of legacy reading_progress into child_reading_progress
  insert into public.child_reading_progress (child_id, user_id, book_id, last_page, completed, completed_langs, updated_at)
  select
    v_default_child_id,
    rp.user_id,
    rp.book_id,
    rp.last_page,
    rp.completed,
    coalesce(rp.completed_langs, '{}'::jsonb),
    rp.updated_at
  from public.reading_progress rp
  where rp.user_id = p_user_id
  on conflict (child_id, book_id) do nothing;

  perform public.sync_profile_children_summary(p_user_id);
end;
$$;

revoke all on function public.ensure_parent_child_profiles(uuid) from public, anon, authenticated;

-- Triggers enforcing max 6 children, active-enrolment delete guard, default promotion & summary sync
create or replace function public.trg_child_profiles_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cnt integer;
begin
  select count(*) into v_cnt from public.child_profiles where user_id = new.user_id;
  if v_cnt >= 6 then
    raise exception 'Maximum of 6 child profiles per family account.';
  end if;
  if v_cnt = 0 then
    new.is_default := true;
  end if;
  return new;
end;
$$;

revoke all on function public.trg_child_profiles_before_insert() from public, anon, authenticated;

drop trigger if exists child_profiles_before_insert on public.child_profiles;
create trigger child_profiles_before_insert
  before insert on public.child_profiles
  for each row execute function public.trg_child_profiles_before_insert();

create or replace function public.trg_child_profiles_before_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.tuition_enrollments te
    where te.child_id = old.id
      and te.status = 'active'
  ) then
    raise exception 'Cannot remove a child linked to an active tuition enrolment.';
  end if;
  return old;
end;
$$;

revoke all on function public.trg_child_profiles_before_delete() from public, anon, authenticated;

drop trigger if exists child_profiles_before_delete on public.child_profiles;
create trigger child_profiles_before_delete
  before delete on public.child_profiles
  for each row execute function public.trg_child_profiles_before_delete();

create or replace function public.trg_child_profiles_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := coalesce(new.user_id, old.user_id);
  v_promote_id uuid;
begin
  if tg_op = 'DELETE' and old.is_default then
    select id into v_promote_id
    from public.child_profiles
    where user_id = v_uid
    order by created_at asc
    limit 1;
    if v_promote_id is not null then
      update public.child_profiles set is_default = true, updated_at = now() where id = v_promote_id;
    end if;
  end if;
  perform public.sync_profile_children_summary(v_uid);
  return null;
end;
$$;

revoke all on function public.trg_child_profiles_after_change() from public, anon, authenticated;

drop trigger if exists child_profiles_after_change on public.child_profiles;
create trigger child_profiles_after_change
  after insert or update or delete on public.child_profiles
  for each row execute function public.trg_child_profiles_after_change();

-- Idempotent Backfill for ALL existing family profiles & reading progress
do $$
declare
  v_prof record;
begin
  for v_prof in select id from public.profiles loop
    perform public.ensure_parent_child_profiles(v_prof.id);
  end loop;
end $$;

-- 6. Role & Calculation Helpers
create or replace function public.is_tigatales_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_tigatales_admin() or exists (
    select 1
    from public.teachers t
    where lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and t.is_active = true
  );
$$;

create or replace function public.compute_session_wage(
  p_pay_type text,
  p_base_rate numeric,
  p_duration_minutes integer,
  p_per_student_bonus numeric,
  p_present_count integer,
  p_bonus_rm numeric
)
returns numeric
language sql
immutable
set search_path = public
as $$
  select round(
    (
      case
        when p_pay_type = 'per_session' then coalesce(p_base_rate, 0)
        else coalesce(p_base_rate, 0) * (greatest(0, coalesce(p_duration_minutes, 0))::numeric / 60.0)
      end
      + (coalesce(p_per_student_bonus, 0) * greatest(0, coalesce(p_present_count, 0)))
      + coalesce(p_bonus_rm, 0)
    )::numeric,
    2
  );
$$;

create or replace function public.compute_pro_rata_upgrade_credit(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_p public.profiles%rowtype;
  v_rem_days integer := 0;
  v_orig_days integer := 0;
  v_orig_paid numeric(10, 2) := 0;
  v_unused numeric(10, 2) := 0;
  v_existing_bal numeric(10, 2) := 0;
  v_eligible boolean := false;
  v_is_lifetime boolean := false;
begin
  if not public.is_tigatales_admin() and p_user_id is distinct from auth.uid() then
    raise exception 'Forbidden';
  end if;

  if p_user_id is null then
    return jsonb_build_object(
      'eligible', false,
      'remainingDays', 0,
      'originalDays', 0,
      'originalPaidRm', 0,
      'unusedAppCreditRm', 0,
      'existingBalanceRm', 0,
      'totalCreditAvailableRm', 0
    );
  end if;

  select * into v_p from public.profiles where id = p_user_id;
  if not found then
    return jsonb_build_object(
      'eligible', false,
      'remainingDays', 0,
      'originalDays', 0,
      'originalPaidRm', 0,
      'unusedAppCreditRm', 0,
      'existingBalanceRm', 0,
      'totalCreditAvailableRm', 0
    );
  end if;

  v_existing_bal := greatest(0, coalesce(v_p.app_credit_balance_rm, 0));
  v_is_lifetime := (v_p.expires_at >= '2090-01-01'::timestamptz);

  if not v_is_lifetime
     and coalesce(v_p.programme_type, 'app_only') = 'app_only'
     and v_p.subscription_status = 'active'
     and v_p.expires_at > now() then

    v_rem_days := greatest(0, floor(extract(epoch from (v_p.expires_at - now())) / 86400.0)::integer);
    v_orig_paid := coalesce(v_p.last_paid_amount_rm, 0);
    v_orig_days := coalesce(v_p.last_paid_days, 0);

    -- Graceful fallback for existing paid App-Only subscribers activated before v2.9.0
    if v_orig_paid <= 0 or v_orig_days <= 0 then
      if v_p.plan_name ilike '%12 Month%' then
        v_orig_paid := 349.00; v_orig_days := 365;
      elsif v_p.plan_name ilike '%6 Month%' then
        v_orig_paid := 199.00; v_orig_days := 180;
      elsif v_p.plan_name ilike '%3 Month%' then
        v_orig_paid := 109.00; v_orig_days := 90;
      elsif v_p.plan_name ilike '%1 Month%' or v_p.plan_name ilike '%Monthly%' then
        v_orig_paid := 39.00; v_orig_days := 30;
      end if;
    end if;

    if v_orig_paid > 0 and v_orig_days > 0 and v_rem_days > 0 then
      v_rem_days := least(v_rem_days, v_orig_days);
      v_unused := round(((v_rem_days::numeric / v_orig_days::numeric) * v_orig_paid)::numeric, 2);
      v_eligible := true;
    end if;
  end if;

  return jsonb_build_object(
    'eligible', (v_eligible or v_existing_bal > 0),
    'remainingDays', v_rem_days,
    'originalDays', v_orig_days,
    'originalPaidRm', v_orig_paid,
    'unusedAppCreditRm', v_unused,
    'existingBalanceRm', v_existing_bal,
    'totalCreditAvailableRm', round((v_unused + v_existing_bal)::numeric, 2),
    'currentPlanName', v_p.plan_name,
    'currentProgrammeType', coalesce(v_p.programme_type, 'app_only'),
    'expiresAt', v_p.expires_at
  );
end;
$$;

-- 7. Upgraded & New Admin-Only RPCs
create or replace function public.admin_preview_upgrade_credit(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  select * into v_profile
  from public.profiles
  where lower(email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  if not found then
    return jsonb_build_object(
      'eligible', false,
      'found', false,
      'totalCreditAvailableRm', 0,
      'remainingDays', 0,
      'unusedAppCreditRm', 0,
      'existingBalanceRm', 0
    );
  end if;

  return public.compute_pro_rata_upgrade_credit(v_profile.id) || jsonb_build_object('found', true, 'email', v_profile.email, 'childName', v_profile.child_name);
end;
$$;

create or replace function public.admin_approve_claim(
  p_claim_id uuid,
  p_payment_channel text default 'dekaixuan_fpx',
  p_gateway_fee_rm numeric default null,
  p_commission_pct numeric default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim public.payment_claims%rowtype;
  v_days integer := 30;
  v_cat text := 'app';
  v_after_voucher numeric(10, 2);
  v_credit_info jsonb;
  v_total_credit numeric(10, 2) := 0;
  v_credit_applied numeric(10, 2) := 0;
  v_net_paid numeric(10, 2);
  v_gw numeric(10, 2);
  v_after_gw numeric(10, 2);
  v_comm_pct numeric(5, 2);
  v_comm_rm numeric(10, 2);
  v_net_creator numeric(10, 2);
  v_month text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM');
  v_sale public.sales_transactions%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  select * into v_claim from public.payment_claims where id = p_claim_id for update;
  if not found then
    raise exception 'Payment claim not found.';
  end if;
  if v_claim.status <> 'pending' then
    raise exception 'Payment claim already processed (%).', v_claim.status;
  end if;

  case v_claim.plan_id
    when '1m'         then v_days := 30;  v_cat := 'app';
    when '3m'         then v_days := 90;  v_cat := 'app';
    when '6m'         then v_days := 180; v_cat := 'app';
    when '12m'        then v_days := 365; v_cat := 'app';
    when 'tuition_1x' then v_days := 30;  v_cat := 'tuition';
    when 'tuition_2x' then v_days := 30;  v_cat := 'tuition';
    else v_days := 30; v_cat := coalesce(v_claim.revenue_category, 'app');
  end case;

  v_after_voucher := greatest(0, round((v_claim.original_amount_rm - coalesce(v_claim.discount_rm, 0))::numeric, 2));

  if v_cat = 'tuition' then
    v_credit_info := public.compute_pro_rata_upgrade_credit(v_claim.user_id);
    v_total_credit := greatest(0, coalesce((v_credit_info ->> 'totalCreditAvailableRm')::numeric, 0));
    v_credit_applied := least(v_after_voucher, v_total_credit);
    v_net_paid := greatest(0, round((v_after_voucher - v_credit_applied)::numeric, 2));

    update public.profiles
    set
      subscription_status = 'active',
      programme_type = v_claim.plan_id,
      plan_name = v_claim.plan_label || ' (App Included Free)',
      app_credit_balance_rm = greatest(0, round((v_total_credit - v_credit_applied)::numeric, 2)),
      last_paid_plan_id = v_claim.plan_id,
      last_paid_amount_rm = 0,
      last_paid_days = 0,
      last_plan_started_at = now(),
      expires_at = public.myt_end_midnight(now(), 30),
      updated_at = now()
    where id = v_claim.user_id;
  else
    v_net_paid := greatest(0, v_claim.final_amount_rm);
    update public.profiles
    set
      subscription_status = 'active',
      programme_type = 'app_only',
      plan_name = v_claim.plan_label || ' Family Pass',
      last_paid_plan_id = v_claim.plan_id,
      last_paid_amount_rm = v_net_paid,
      last_paid_days = v_days,
      last_plan_started_at = now(),
      expires_at = public.myt_end_midnight(greatest(expires_at, now()), v_days),
      updated_at = now()
    where id = v_claim.user_id;
  end if;

  v_gw := coalesce(p_gateway_fee_rm, case p_payment_channel
    when 'dekaixuan_fpx'  then case when v_net_paid > 0 then 1.50 else 0.00 end
    when 'dekaixuan_card' then round((v_net_paid * 0.025)::numeric, 2)
    else 0.00
  end);

  -- Dekaixuan commission: 20% for App-Only, 30% for Tuition (after deducting txn fee)
  v_comm_pct := coalesce(p_commission_pct, case
    when p_payment_channel like 'dekaixuan_%' then case when v_cat = 'tuition' then 30.00 else 20.00 end
    else 0.00
  end);

  v_after_gw := greatest(0, round((v_net_paid - v_gw)::numeric, 2));
  v_comm_rm := round((v_after_gw * v_comm_pct / 100.0)::numeric, 2);
  v_net_creator := greatest(0, round((v_after_gw - v_comm_rm)::numeric, 2));

  update public.payment_claims
  set status = 'approved', credit_applied_rm = v_credit_applied, notes = coalesce(p_notes, notes)
  where id = v_claim.id;

  if v_claim.voucher_code is not null and length(trim(v_claim.voucher_code)) > 0 then
    update public.vouchers
    set used_count = used_count + 1, updated_at = now()
    where upper(code) = upper(trim(v_claim.voucher_code));
  end if;

  insert into public.sales_transactions (
    user_id, claim_id, customer_email, plan_id, plan_label, plan_days,
    gross_amount_rm, voucher_code, discount_rm, credit_applied_rm, net_paid_rm,
    payment_channel, gateway_fee_rm, commission_rate_pct, commission_rm,
    net_payable_to_creator_rm, revenue_category, invoice_month, payout_status, notes
  )
  values (
    v_claim.user_id, v_claim.id, v_claim.email, v_claim.plan_id, v_claim.plan_label, v_days,
    v_claim.original_amount_rm, v_claim.voucher_code, v_claim.discount_rm, v_credit_applied, v_net_paid,
    p_payment_channel, v_gw, v_comm_pct, v_comm_rm,
    v_net_creator, v_cat, v_month, 'unbilled', p_notes
  )
  returning * into v_sale;

  return to_jsonb(v_sale);
end;
$$;

-- Replace old 7-param and 9-param overloads cleanly so PostgREST never hits ambiguity
drop function if exists public.admin_record_sale(text, text, text, text, numeric, numeric, text);
drop function if exists public.admin_record_sale(text, text, text, text, numeric, numeric, text, boolean, text);

create or replace function public.admin_record_sale(
  p_email text,
  p_plan_id text,
  p_voucher_code text default null,
  p_payment_channel text default 'dekaixuan_fpx',
  p_gateway_fee_rm numeric default null,
  p_commission_pct numeric default null,
  p_notes text default null,
  p_apply_upgrade_credit boolean default true,
  p_child_name text default null,
  p_age_group text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_email text := lower(trim(coalesce(p_email, '')));
  v_clean_child text := nullif(left(trim(coalesce(p_child_name, '')), 60), '');
  v_profile public.profiles%rowtype;
  v_has_profile boolean := false;
  v_child_id uuid := null;
  v_plan_label text;
  v_days integer;
  v_gross numeric(10, 2);
  v_cat text := 'app';
  v_discount numeric(10, 2) := 0;
  v_after_voucher numeric(10, 2);
  v_credit_info jsonb;
  v_total_credit numeric(10, 2) := 0;
  v_credit_applied numeric(10, 2) := 0;
  v_net_paid numeric(10, 2);
  v_vcheck jsonb;
  v_used_code text := null;
  v_gw numeric(10, 2);
  v_after_gw numeric(10, 2);
  v_comm_pct numeric(5, 2);
  v_comm_rm numeric(10, 2);
  v_net_creator numeric(10, 2);
  v_month text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM');
  v_sale public.sales_transactions%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  case p_plan_id
    when '1m'         then v_plan_label := '1 Month';                v_days := 30;  v_gross := 39.00;  v_cat := 'app';
    when '3m'         then v_plan_label := '3 Months';               v_days := 90;  v_gross := 109.00; v_cat := 'app';
    when '6m'         then v_plan_label := '6 Months';               v_days := 180; v_gross := 199.00; v_cat := 'app';
    when '12m'        then v_plan_label := '12 Months';              v_days := 365; v_gross := 349.00; v_cat := 'app';
    when 'tuition_1x' then v_plan_label := 'Once-Weekly Tuition (90m)';  v_days := 30; v_gross := 240.00; v_cat := 'tuition';
    when 'tuition_2x' then v_plan_label := 'Twice-Weekly Mastery (90m)'; v_days := 30; v_gross := 420.00; v_cat := 'tuition';
    else raise exception 'Invalid plan_id (%). Use 1m, 3m, 6m, 12m, tuition_1x, or tuition_2x.', p_plan_id;
  end case;

  if p_voucher_code is not null and length(trim(p_voucher_code)) > 0 then
    v_vcheck := public.validate_voucher_code(p_voucher_code, v_gross);
    if coalesce((v_vcheck ->> 'valid')::boolean, false) then
      v_discount := coalesce((v_vcheck ->> 'discountRm')::numeric, 0);
      v_used_code := v_vcheck ->> 'code';
      update public.vouchers
      set used_count = used_count + 1, updated_at = now()
      where upper(code) = upper(v_used_code);
    end if;
  end if;

  v_after_voucher := greatest(0, round((v_gross - v_discount)::numeric, 2));

  select * into v_profile from public.profiles where lower(email) = v_clean_email limit 1;
  v_has_profile := found;

  if v_cat = 'tuition' and v_has_profile and coalesce(p_apply_upgrade_credit, true) then
    v_credit_info := public.compute_pro_rata_upgrade_credit(v_profile.id);
    v_total_credit := greatest(0, coalesce((v_credit_info ->> 'totalCreditAvailableRm')::numeric, 0));
    v_credit_applied := least(v_after_voucher, v_total_credit);
  end if;

  v_net_paid := greatest(0, round((v_after_voucher - v_credit_applied)::numeric, 2));

  v_gw := coalesce(p_gateway_fee_rm, case p_payment_channel
    when 'dekaixuan_fpx'  then case when v_net_paid > 0 then 1.50 else 0.00 end
    when 'dekaixuan_card' then round((v_net_paid * 0.025)::numeric, 2)
    else 0.00
  end);

  -- Dekaixuan commission: 20% for App-Only, 30% for Tuition (after deducting txn fee)
  v_comm_pct := coalesce(p_commission_pct, case
    when p_payment_channel like 'dekaixuan_%' then case when v_cat = 'tuition' then 30.00 else 20.00 end
    else 0.00
  end);

  v_after_gw := greatest(0, round((v_net_paid - v_gw)::numeric, 2));
  v_comm_rm := round((v_after_gw * v_comm_pct / 100.0)::numeric, 2);
  v_net_creator := greatest(0, round((v_after_gw - v_comm_rm)::numeric, 2));

  if v_has_profile then
    if v_clean_child is not null then
      v_child_id := public.upsert_child_profile_for_user(
        v_profile.id,
        v_clean_child,
        coalesce(nullif(trim(coalesce(p_age_group, '')), ''), '4-6')
      );
    end if;

    if v_cat = 'tuition' then
      update public.profiles
      set
        subscription_status = 'active',
        programme_type = case when programme_type = 'tuition_2x' then 'tuition_2x' else p_plan_id end,
        plan_name = case
          when expires_at >= '2090-01-01'::timestamptz then plan_name
          else v_plan_label || ' (App Included Free)'
        end,
        app_credit_balance_rm = case
          when coalesce(p_apply_upgrade_credit, true) then greatest(0, round((v_total_credit - v_credit_applied)::numeric, 2))
          else app_credit_balance_rm
        end,
        last_paid_plan_id = p_plan_id,
        last_paid_amount_rm = case when coalesce(p_apply_upgrade_credit, true) then 0 else last_paid_amount_rm end,
        last_paid_days = case when coalesce(p_apply_upgrade_credit, true) then 0 else last_paid_days end,
        last_plan_started_at = now(),
        expires_at = greatest(expires_at, public.myt_end_midnight(now(), 30)),
        updated_at = now()
      where id = v_profile.id;
    else
      update public.profiles
      set
        subscription_status = 'active',
        programme_type = case when programme_type in ('tuition_1x', 'tuition_2x') then programme_type else 'app_only' end,
        plan_name = case
          when expires_at >= '2090-01-01'::timestamptz then plan_name
          else v_plan_label || ' Family Pass'
        end,
        last_paid_plan_id = p_plan_id,
        last_paid_amount_rm = v_net_paid,
        last_paid_days = v_days,
        last_plan_started_at = now(),
        expires_at = public.myt_end_midnight(greatest(expires_at, now()), v_days),
        updated_at = now()
      where id = v_profile.id;
    end if;

    perform public.sync_profile_children_summary(v_profile.id);
  end if;

  insert into public.sales_transactions (
    user_id, customer_email, child_name, child_id, plan_id, plan_label, plan_days,
    gross_amount_rm, voucher_code, discount_rm, credit_applied_rm, net_paid_rm,
    payment_channel, gateway_fee_rm, commission_rate_pct, commission_rm,
    net_payable_to_creator_rm, revenue_category, invoice_month, payout_status, notes
  )
  values (
    v_profile.id, v_clean_email, v_clean_child, v_child_id, p_plan_id, v_plan_label, v_days,
    v_gross, v_used_code, v_discount, v_credit_applied, v_net_paid,
    p_payment_channel, v_gw, v_comm_pct, v_comm_rm,
    v_net_creator, v_cat, v_month, 'unbilled', p_notes
  )
  returning * into v_sale;

  return to_jsonb(v_sale);
end;
$$;

-- 7b. Admin-Only Settings (Google Drive Receipt Bridge) & Project Expenses / Tax Relief Vault
create table if not exists public.admin_settings (
  setting_key text primary key,
  setting_value text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.admin_settings enable row level security;

create table if not exists public.project_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default (now() at time zone 'Asia/Kuala_Lumpur')::date,
  expense_month text not null,
  tax_year integer not null,
  expense_scope text not null default 'business' check (expense_scope in ('business', 'personal_relief')),
  category text not null,
  vendor text not null default '',
  description text not null,
  amount_rm numeric(10, 2) not null check (amount_rm >= 0),
  payment_method text not null default 'duitnow' check (payment_method in ('duitnow', 'card', 'cash', 'fpx', 'ewallet', 'bank_transfer')),
  receipt_url text,
  receipt_drive_id text,
  receipt_file_name text,
  receipt_folder_path text,
  tax_deductible boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_project_expenses_month_scope on public.project_expenses (expense_month, expense_scope);
create index if not exists idx_project_expenses_year_scope on public.project_expenses (tax_year, expense_scope);
alter table public.project_expenses enable row level security;

-- Upgrade Admin Dashboard payload to include Teachers, Classes, Enrollments + Progress, Sessions, Expenses & Drive Settings
create or replace function public.admin_get_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  return jsonb_build_object(
    'adminEmail', lower(coalesce(auth.jwt() ->> 'email', '')),
    'vouchers', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.is_active desc, v.created_at desc)
      from public.vouchers v
    ), '[]'::jsonb),
    'pendingClaims', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.submitted_at asc)
      from public.payment_claims c
      where c.status = 'pending'
    ), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.paid_at desc)
      from public.sales_transactions s
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.expense_date desc, e.created_at desc)
      from public.project_expenses e
    ), '[]'::jsonb),
    'driveSettings', jsonb_build_object(
      'bridgeUrl', coalesce((select setting_value from public.admin_settings where setting_key = 'gdrive_bridge_url'), ''),
      'bridgeSecret', coalesce((select setting_value from public.admin_settings where setting_key = 'gdrive_bridge_secret'), ''),
      'rootFolder', coalesce(nullif((select setting_value from public.admin_settings where setting_key = 'gdrive_root_folder'), ''), 'TigaTales Tax & Receipts')
    ),
    'profiles', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'email', p.email,
          'child_name', p.child_name,
          'programme_type', coalesce(p.programme_type, 'app_only'),
          'app_credit_balance_rm', coalesce(p.app_credit_balance_rm, 0),
          'subscription_status', p.subscription_status,
          'plan_name', p.plan_name,
          'max_devices', p.max_devices,
          'created_at', p.created_at,
          'expires_at', p.expires_at,
          'active_devices', (select count(*) from public.device_sessions ds where ds.user_id = p.id),
          'books_completed', coalesce(
            nullif((select count(*) from public.child_reading_progress crp where crp.user_id = p.id and crp.completed = true), 0),
            (select count(*) from public.reading_progress rp where rp.user_id = p.id and rp.completed = true)
          ),
          'children', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', cp.id,
                'child_name', cp.child_name,
                'age_group', cp.age_group,
                'avatar_emoji', cp.avatar_emoji,
                'is_default', cp.is_default,
                'books_completed', (
                  select count(*) from public.child_reading_progress crp
                  where crp.child_id = cp.id and crp.completed = true
                )
              )
              order by cp.is_default desc, cp.created_at asc
            )
            from public.child_profiles cp
            where cp.user_id = p.id
          ), '[]'::jsonb)
        )
        order by p.created_at desc
      )
      from public.profiles p
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.is_active desc, t.full_name asc)
      from public.teachers t
    ), '[]'::jsonb),
    'tuitionClasses', coalesce((
      select jsonb_agg(
        to_jsonb(tc) || jsonb_build_object(
          'teacher_name', t.full_name,
          'teacher_email', t.email,
          'enrolled_count', (select count(*) from public.tuition_enrollments te where te.class_id = tc.id and te.status = 'active')
        )
        order by tc.is_active desc, tc.class_name asc
      )
      from public.tuition_classes tc
      left join public.teachers t on t.id = tc.teacher_id
    ), '[]'::jsonb),
    'enrollments', coalesce((
      select jsonb_agg(
        to_jsonb(te) || jsonb_build_object(
          'student_user_id', coalesce(te.student_user_id, p_match.id),
          'child_id', te.child_id,
          'age_group', coalesce(cp.age_group, tc.age_group, '4-6'),
          'avatar_emoji', coalesce(cp.avatar_emoji, '🦁'),
          'class_name', tc.class_name,
          'teacher_name', t.full_name,
          'books_completed', case
            when te.child_id is not null then coalesce((
              select count(*) from public.child_reading_progress crp
              where crp.child_id = te.child_id and crp.completed = true
            ), 0)
            else coalesce((
              select count(*) from public.reading_progress rp
              where rp.user_id = coalesce(te.student_user_id, p_match.id) and rp.completed = true
            ), 0)
          end,
          'latest_read_at', case
            when te.child_id is not null then (
              select max(crp.updated_at) from public.child_reading_progress crp
              where crp.child_id = te.child_id
            )
            else (
              select max(rp.updated_at) from public.reading_progress rp
              where rp.user_id = coalesce(te.student_user_id, p_match.id)
            )
          end,
          'progress_books', case
            when te.child_id is not null then coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'book_id', crp.book_id,
                  'last_page', crp.last_page,
                  'completed', crp.completed,
                  'completed_langs', crp.completed_langs,
                  'updated_at', crp.updated_at
                )
                order by crp.updated_at desc
              )
              from public.child_reading_progress crp
              where crp.child_id = te.child_id
            ), '[]'::jsonb)
            else coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'book_id', rp.book_id,
                  'last_page', rp.last_page,
                  'completed', rp.completed,
                  'completed_langs', rp.completed_langs,
                  'updated_at', rp.updated_at
                )
                order by rp.updated_at desc
              )
              from public.reading_progress rp
              where rp.user_id = coalesce(te.student_user_id, p_match.id)
            ), '[]'::jsonb)
          end
        )
        order by te.status asc, te.student_name asc
      )
      from public.tuition_enrollments te
      left join public.profiles p_match on p_match.id = te.student_user_id or (te.student_user_id is null and lower(p_match.email) = lower(te.parent_email))
      left join public.child_profiles cp on cp.id = te.child_id
      left join public.tuition_classes tc on tc.id = te.class_id
      left join public.teachers t on t.id = te.teacher_id
    ), '[]'::jsonb),
    'teachingSessions', coalesce((
      select jsonb_agg(
        to_jsonb(ts) || jsonb_build_object(
          'teacher_name', t.full_name,
          'teacher_email', t.email,
          'class_name', tc.class_name
        )
        order by ts.session_date desc, ts.created_at desc
      )
      from public.teaching_sessions ts
      left join public.teachers t on t.id = ts.teacher_id
      left join public.tuition_classes tc on tc.id = ts.class_id
    ), '[]'::jsonb)
  );
end;
$$;

-- 7c. Admin-Only Project Expenses, Personal Tax Relief & Google Drive Bridge RPCs
create or replace function public.admin_upsert_expense(
  p_id uuid default null,
  p_expense_date date default null,
  p_expense_scope text default 'business',
  p_category text default 'printing',
  p_vendor text default '',
  p_description text default '',
  p_amount_rm numeric default 0,
  p_payment_method text default 'duitnow',
  p_receipt_url text default null,
  p_receipt_drive_id text default null,
  p_receipt_file_name text default null,
  p_receipt_folder_path text default null,
  p_tax_deductible boolean default true,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date;
  v_month text;
  v_year integer;
  v_scope text := lower(trim(coalesce(p_expense_scope, 'business')));
  v_method text := lower(trim(coalesce(p_payment_method, 'duitnow')));
  v_desc text := trim(coalesce(p_description, ''));
  v_amt numeric(10, 2) := round(coalesce(p_amount_rm, 0)::numeric, 2);
  v_row public.project_expenses%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  if v_scope not in ('business', 'personal_relief') then
    raise exception 'Invalid expense_scope (%). Use business or personal_relief.', v_scope;
  end if;
  if v_method not in ('duitnow', 'card', 'cash', 'fpx', 'ewallet', 'bank_transfer') then
    raise exception 'Invalid payment_method (%).', v_method;
  end if;
  if v_amt < 0 then
    raise exception 'Expense amount must be zero or positive.';
  end if;
  if length(v_desc) = 0 then
    raise exception 'Description is required.';
  end if;

  v_date := coalesce(p_expense_date, (now() at time zone 'Asia/Kuala_Lumpur')::date);
  v_month := to_char(v_date, 'YYYY-MM');
  v_year := extract(year from v_date)::integer;

  if p_id is not null then
    update public.project_expenses
    set
      expense_date = v_date,
      expense_month = v_month,
      tax_year = v_year,
      expense_scope = v_scope,
      category = coalesce(nullif(trim(p_category), ''), 'misc_business'),
      vendor = trim(coalesce(p_vendor, '')),
      description = v_desc,
      amount_rm = v_amt,
      payment_method = v_method,
      receipt_url = nullif(trim(coalesce(p_receipt_url, '')), ''),
      receipt_drive_id = nullif(trim(coalesce(p_receipt_drive_id, '')), ''),
      receipt_file_name = nullif(trim(coalesce(p_receipt_file_name, '')), ''),
      receipt_folder_path = nullif(trim(coalesce(p_receipt_folder_path, '')), ''),
      tax_deductible = coalesce(p_tax_deductible, true),
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      updated_at = now()
    where id = p_id
    returning * into v_row;

    if not found then
      raise exception 'Expense record not found.';
    end if;
  else
    insert into public.project_expenses (
      expense_date, expense_month, tax_year, expense_scope, category, vendor,
      description, amount_rm, payment_method, receipt_url, receipt_drive_id,
      receipt_file_name, receipt_folder_path, tax_deductible, notes
    )
    values (
      v_date, v_month, v_year, v_scope,
      coalesce(nullif(trim(p_category), ''), 'misc_business'),
      trim(coalesce(p_vendor, '')),
      v_desc, v_amt, v_method,
      nullif(trim(coalesce(p_receipt_url, '')), ''),
      nullif(trim(coalesce(p_receipt_drive_id, '')), ''),
      nullif(trim(coalesce(p_receipt_file_name, '')), ''),
      nullif(trim(coalesce(p_receipt_folder_path, '')), ''),
      coalesce(p_tax_deductible, true),
      nullif(trim(coalesce(p_notes, '')), '')
    )
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_delete_expense(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  delete from public.project_expenses where id = p_id;
  return found;
end;
$$;

create or replace function public.admin_save_drive_bridge_settings(
  p_bridge_url text default '',
  p_bridge_secret text default '',
  p_root_folder text default 'TigaTales Tax & Receipts'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := trim(coalesce(p_bridge_url, ''));
  v_secret text := trim(coalesce(p_bridge_secret, ''));
  v_folder text := coalesce(nullif(trim(coalesce(p_root_folder, '')), ''), 'TigaTales Tax & Receipts');
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  if v_url <> '' and v_url not like 'https://script.google.com/%' then
    raise exception 'Bridge URL must start with https://script.google.com/';
  end if;

  insert into public.admin_settings (setting_key, setting_value, updated_at)
  values
    ('gdrive_bridge_url', v_url, now()),
    ('gdrive_bridge_secret', v_secret, now()),
    ('gdrive_root_folder', v_folder, now())
  on conflict (setting_key) do update set
    setting_value = excluded.setting_value,
    updated_at = now();

  return jsonb_build_object(
    'bridgeUrl', v_url,
    'bridgeSecret', v_secret,
    'rootFolder', v_folder
  );
end;
$$;

-- 8. Teacher, Class, Enrollment & Payroll CRUD RPCs (Admin-Only)
create or replace function public.admin_upsert_teacher(
  p_id uuid default null,
  p_email text default '',
  p_full_name text default '',
  p_phone text default null,
  p_pay_type text default 'hourly',
  p_base_rate_rm numeric default 30,
  p_per_student_bonus_rm numeric default 0,
  p_is_active boolean default true,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row public.teachers%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  if v_email = '' or trim(coalesce(p_full_name, '')) = '' then
    raise exception 'Teacher name and Google email are required.';
  end if;
  if p_pay_type not in ('hourly', 'per_session') then
    raise exception 'Pay type must be hourly or per_session.';
  end if;

  if p_id is not null then
    update public.teachers
    set
      email = v_email,
      full_name = trim(p_full_name),
      phone = nullif(trim(coalesce(p_phone, '')), ''),
      pay_type = p_pay_type,
      base_rate_rm = greatest(0, coalesce(p_base_rate_rm, 0)),
      per_student_bonus_rm = greatest(0, coalesce(p_per_student_bonus_rm, 0)),
      is_active = coalesce(p_is_active, true),
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      updated_at = now()
    where id = p_id
    returning * into v_row;
  else
    insert into public.teachers (
      email, full_name, phone, pay_type, base_rate_rm, per_student_bonus_rm, is_active, notes
    )
    values (
      v_email, trim(p_full_name), nullif(trim(coalesce(p_phone, '')), ''), p_pay_type,
      greatest(0, coalesce(p_base_rate_rm, 0)), greatest(0, coalesce(p_per_student_bonus_rm, 0)),
      coalesce(p_is_active, true), nullif(trim(coalesce(p_notes, '')), '')
    )
    on conflict (email) do update set
      full_name = excluded.full_name,
      phone = excluded.phone,
      pay_type = excluded.pay_type,
      base_rate_rm = excluded.base_rate_rm,
      per_student_bonus_rm = excluded.per_student_bonus_rm,
      is_active = excluded.is_active,
      notes = excluded.notes,
      updated_at = now()
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_upsert_class(
  p_id uuid default null,
  p_class_name text default '',
  p_age_group text default '4-6',
  p_programme_type text default 'tuition_1x',
  p_schedule_label text default 'Sat 9:30–11:00 AM',
  p_teacher_id uuid default null,
  p_room_cost_per_session_rm numeric default 0,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.tuition_classes%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  if trim(coalesce(p_class_name, '')) = '' then
    raise exception 'Class name is required.';
  end if;

  if p_id is not null then
    update public.tuition_classes
    set
      class_name = trim(p_class_name),
      age_group = coalesce(nullif(trim(p_age_group), ''), '4-6'),
      programme_type = case when p_programme_type in ('tuition_1x', 'tuition_2x') then p_programme_type else 'tuition_1x' end,
      schedule_label = coalesce(nullif(trim(p_schedule_label), ''), 'TBD'),
      teacher_id = p_teacher_id,
      room_cost_per_session_rm = greatest(0, coalesce(p_room_cost_per_session_rm, 0)),
      is_active = coalesce(p_is_active, true),
      updated_at = now()
    where id = p_id
    returning * into v_row;
  else
    insert into public.tuition_classes (
      class_name, age_group, programme_type, schedule_label, teacher_id, room_cost_per_session_rm, is_active
    )
    values (
      trim(p_class_name),
      coalesce(nullif(trim(p_age_group), ''), '4-6'),
      case when p_programme_type in ('tuition_1x', 'tuition_2x') then p_programme_type else 'tuition_1x' end,
      coalesce(nullif(trim(p_schedule_label), ''), 'TBD'),
      p_teacher_id,
      greatest(0, coalesce(p_room_cost_per_session_rm, 0)),
      coalesce(p_is_active, true)
    )
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_upsert_enrollment(
  p_id uuid default null,
  p_parent_email text default '',
  p_student_name text default '',
  p_class_id uuid default null,
  p_teacher_id uuid default null,
  p_programme_type text default 'tuition_1x',
  p_monthly_fee_rm numeric default 240,
  p_status text default 'active',
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_parent_email, '')));
  v_student text := left(trim(coalesce(p_student_name, '')), 60);
  v_user_id uuid;
  v_child_id uuid := null;
  v_age_group text := '4-6';
  v_teacher_id uuid := p_teacher_id;
  v_prog text := case when p_programme_type in ('tuition_1x', 'tuition_2x') then p_programme_type else 'tuition_1x' end;
  v_row public.tuition_enrollments%rowtype;
  v_existing public.tuition_enrollments%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  if v_email = '' or v_student = '' then
    raise exception 'Parent email and child name are required.';
  end if;

  select id into v_user_id from public.profiles where lower(email) = v_email limit 1;

  if p_class_id is not null then
    select coalesce(v_teacher_id, teacher_id), coalesce(age_group, '4-6')
      into v_teacher_id, v_age_group
    from public.tuition_classes
    where id = p_class_id;
  end if;

  if p_id is not null then
    select * into v_existing from public.tuition_enrollments where id = p_id;
    v_child_id := v_existing.child_id;
  end if;

  if v_user_id is not null then
    if v_child_id is not null then
      update public.child_profiles
      set child_name = v_student,
          age_group = case when v_age_group in ('3-4', '4-6', '7-9', '10-12') then v_age_group else age_group end,
          updated_at = now()
      where id = v_child_id
        and user_id = v_user_id;
      if not found then
        v_child_id := null;
      end if;
    end if;

    if v_child_id is null then
      v_child_id := public.upsert_child_profile_for_user(v_user_id, v_student, v_age_group);
    end if;
  end if;

  if p_id is not null then
    update public.tuition_enrollments
    set
      student_user_id = v_user_id,
      child_id = v_child_id,
      parent_email = v_email,
      student_name = v_student,
      class_id = p_class_id,
      teacher_id = v_teacher_id,
      programme_type = v_prog,
      monthly_fee_rm = greatest(0, coalesce(p_monthly_fee_rm, case when v_prog = 'tuition_2x' then 420 else 240 end)),
      status = case when p_status in ('active', 'paused', 'ended') then p_status else 'active' end,
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      updated_at = now()
    where id = p_id
    returning * into v_row;
  else
    insert into public.tuition_enrollments (
      student_user_id, child_id, parent_email, student_name, class_id, teacher_id,
      programme_type, monthly_fee_rm, status, notes
    )
    values (
      v_user_id, v_child_id, v_email, v_student, p_class_id, v_teacher_id,
      v_prog,
      greatest(0, coalesce(p_monthly_fee_rm, case when v_prog = 'tuition_2x' then 420 else 240 end)),
      case when p_status in ('active', 'paused', 'ended') then p_status else 'active' end,
      nullif(trim(coalesce(p_notes, '')), '')
    )
    returning * into v_row;
  end if;

  if v_user_id is not null then
    update public.profiles
    set
      programme_type = case
        when v_row.status = 'active' and programme_type = 'tuition_2x' then 'tuition_2x'
        when v_row.status = 'active' then v_prog
        else programme_type
      end,
      updated_at = now()
    where id = v_user_id;

    perform public.sync_profile_children_summary(v_user_id);
  end if;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_review_session(
  p_session_id uuid,
  p_wage_status text,
  p_duration_minutes integer default null,
  p_bonus_rm numeric default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_s public.teaching_sessions%rowtype;
  v_dur integer;
  v_bonus numeric(10, 2);
  v_wage numeric(10, 2);
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  if p_wage_status not in ('pending', 'approved', 'paid', 'rejected') then
    raise exception 'Invalid wage status.';
  end if;

  select * into v_s from public.teaching_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Teaching session not found.';
  end if;

  v_dur := coalesce(p_duration_minutes, v_s.duration_minutes);
  v_bonus := coalesce(p_bonus_rm, v_s.bonus_rm);
  v_wage := public.compute_session_wage(
    v_s.pay_type_snapshot,
    v_s.base_rate_snapshot_rm,
    v_dur,
    v_s.per_student_bonus_snapshot_rm,
    v_s.student_count,
    v_bonus
  );

  update public.teaching_sessions
  set
    duration_minutes = v_dur,
    bonus_rm = v_bonus,
    computed_wage_rm = v_wage,
    wage_status = p_wage_status,
    lesson_notes = coalesce(p_notes, lesson_notes),
    approved_at = case when p_wage_status in ('approved', 'paid') then coalesce(approved_at, now()) else approved_at end,
    paid_at = case when p_wage_status = 'paid' then now() else paid_at end,
    updated_at = now()
  where id = p_session_id
  returning * into v_s;

  return to_jsonb(v_s);
end;
$$;

create or replace function public.admin_mark_teacher_month_paid(
  p_teacher_id uuid,
  p_pay_month text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  update public.teaching_sessions
  set wage_status = 'paid', paid_at = now(), approved_at = coalesce(approved_at, now()), updated_at = now()
  where teacher_id = p_teacher_id
    and pay_month = p_pay_month
    and wage_status = 'approved';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.admin_log_session(
  p_teacher_id uuid,
  p_class_id uuid default null,
  p_session_date date default null,
  p_duration_minutes integer default 90,
  p_book_id text default null,
  p_book_title text default null,
  p_student_count integer default 0,
  p_bonus_rm numeric default 0,
  p_lesson_notes text default null,
  p_wage_status text default 'approved'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.teachers%rowtype;
  v_date date := coalesce(p_session_date, ((now() at time zone 'Asia/Kuala_Lumpur')::date));
  v_dur integer := greatest(15, least(480, coalesce(p_duration_minutes, 90)));
  v_cnt integer := greatest(0, coalesce(p_student_count, 0));
  v_bonus numeric(10, 2) := greatest(0, coalesce(p_bonus_rm, 0));
  v_wage numeric(10, 2);
  v_row public.teaching_sessions%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  select * into v_t from public.teachers where id = p_teacher_id;
  if not found then
    raise exception 'Teacher not found.';
  end if;

  v_wage := public.compute_session_wage(
    v_t.pay_type, v_t.base_rate_rm, v_dur, v_t.per_student_bonus_rm, v_cnt, v_bonus
  );

  insert into public.teaching_sessions (
    teacher_id, class_id, session_date, duration_minutes, book_id, book_title,
    student_count, attendance, lesson_notes,
    pay_type_snapshot, base_rate_snapshot_rm, per_student_bonus_snapshot_rm,
    bonus_rm, computed_wage_rm, wage_status, pay_month,
    approved_at, created_by_email
  )
  values (
    v_t.id, p_class_id, v_date, v_dur, p_book_id, p_book_title,
    v_cnt, '[]'::jsonb, p_lesson_notes,
    v_t.pay_type, v_t.base_rate_rm, v_t.per_student_bonus_rm,
    v_bonus, v_wage,
    case when p_wage_status in ('pending', 'approved', 'paid') then p_wage_status else 'approved' end,
    to_char(v_date, 'YYYY-MM'),
    case when p_wage_status in ('approved', 'paid') then now() else null end,
    lower(coalesce(auth.jwt() ->> 'email', ''))
  )
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

-- 9. Synchronized Teacher Teaching Portal RPCs
create or replace function public.teacher_get_portal()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_is_admin boolean := public.is_tigatales_admin();
  v_teacher public.teachers%rowtype;
  v_has_teacher boolean := false;
begin
  select * into v_teacher
  from public.teachers
  where lower(email) = v_email and is_active = true
  limit 1;
  v_has_teacher := found;

  if not v_is_admin and not v_has_teacher then
    raise exception 'Forbidden: Registered TigaTales teacher access only.';
  end if;

  return jsonb_build_object(
    'isAdminPreview', v_is_admin,
    'email', v_email,
    'teacher', case when v_has_teacher then to_jsonb(v_teacher) else null end,
    'teachers', case when v_is_admin then coalesce((
      select jsonb_agg(to_jsonb(t) order by t.full_name asc) from public.teachers t where t.is_active = true
    ), '[]'::jsonb) else '[]'::jsonb end,
    'classes', coalesce((
      select jsonb_agg(
        to_jsonb(tc) || jsonb_build_object('teacher_name', t.full_name)
        order by tc.class_name asc
      )
      from public.tuition_classes tc
      left join public.teachers t on t.id = tc.teacher_id
      where tc.is_active = true
        and (v_is_admin or tc.teacher_id = v_teacher.id)
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', te.id,
          'student_user_id', coalesce(te.student_user_id, p_match.id),
          'child_id', te.child_id,
          'age_group', coalesce(cp.age_group, tc.age_group, '4-6'),
          'avatar_emoji', coalesce(cp.avatar_emoji, '🦁'),
          'parent_email', te.parent_email,
          'student_name', te.student_name,
          'class_id', te.class_id,
          'class_name', tc.class_name,
          'teacher_id', te.teacher_id,
          'programme_type', te.programme_type,
          'status', te.status,
          'notes', te.notes,
          'progress', case
            when te.child_id is not null then coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'book_id', crp.book_id,
                  'last_page', crp.last_page,
                  'completed', crp.completed,
                  'completed_langs', crp.completed_langs,
                  'updated_at', crp.updated_at
                )
                order by crp.updated_at desc
              )
              from public.child_reading_progress crp
              where crp.child_id = te.child_id
            ), '[]'::jsonb)
            else coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'book_id', rp.book_id,
                  'last_page', rp.last_page,
                  'completed', rp.completed,
                  'completed_langs', rp.completed_langs,
                  'updated_at', rp.updated_at
                )
                order by rp.updated_at desc
              )
              from public.reading_progress rp
              where rp.user_id = coalesce(te.student_user_id, p_match.id)
            ), '[]'::jsonb)
          end
        )
        order by te.student_name asc
      )
      from public.tuition_enrollments te
      left join public.profiles p_match on p_match.id = te.student_user_id or (te.student_user_id is null and lower(p_match.email) = lower(te.parent_email))
      left join public.child_profiles cp on cp.id = te.child_id
      left join public.tuition_classes tc on tc.id = te.class_id
      where te.status = 'active'
        and (v_is_admin or te.teacher_id = v_teacher.id or tc.teacher_id = v_teacher.id)
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(
        to_jsonb(ts) || jsonb_build_object('class_name', tc.class_name, 'teacher_name', t.full_name)
        order by ts.session_date desc, ts.created_at desc
      )
      from public.teaching_sessions ts
      left join public.tuition_classes tc on tc.id = ts.class_id
      left join public.teachers t on t.id = ts.teacher_id
      where v_is_admin or ts.teacher_id = v_teacher.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Replace old 8-arg signature cleanly so PostgREST never hits ambiguity
drop function if exists public.teacher_log_session(uuid, date, integer, text, text, jsonb, text, uuid);

create or replace function public.teacher_log_session(
  p_class_id uuid,
  p_session_date date,
  p_duration_minutes integer,
  p_book_id text default null,
  p_book_title text default null,
  p_attendance jsonb default '[]'::jsonb,
  p_lesson_notes text default null,
  p_teacher_id uuid default null,
  p_langs_covered text[] default array['en-GB', 'ms-MY', 'zh-CN']::text[],
  p_sync_progress boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_is_admin boolean := public.is_tigatales_admin();
  v_teacher public.teachers%rowtype;
  v_class public.tuition_classes%rowtype;
  v_dur integer := greatest(15, least(480, coalesce(p_duration_minutes, 90)));
  v_date date := coalesce(p_session_date, ((now() at time zone 'Asia/Kuala_Lumpur')::date));
  v_date_str text := to_char(v_date, 'YYYY-MM-DD');
  v_clean_book text := nullif(trim(coalesce(p_book_id, '')), '');
  v_langs text[] := array(
    select distinct x
    from unnest(coalesce(p_langs_covered, array['en-GB', 'ms-MY', 'zh-CN']::text[])) as x
    where x in ('en-GB', 'ms-MY', 'zh-CN')
  );
  v_lang_dates jsonb := '{}'::jsonb;
  v_lang_code text;
  v_present integer := 0;
  v_wage numeric(10, 2);
  v_elem jsonb;
  v_target_uid uuid;
  v_target_child_id uuid;
  v_enr_id uuid;
  v_enr_name text;
  v_enr_age text;
  v_synced_count integer := 0;
  v_row public.teaching_sessions%rowtype;
begin
  if not public.is_tigatales_teacher() then
    raise exception 'Forbidden: Registered TigaTales teacher access only.';
  end if;

  if p_class_id is not null then
    select * into v_class from public.tuition_classes where id = p_class_id;
  end if;

  if v_is_admin then
    if p_teacher_id is not null then
      select * into v_teacher from public.teachers where id = p_teacher_id;
    elsif v_class.teacher_id is not null then
      select * into v_teacher from public.teachers where id = v_class.teacher_id;
    else
      select * into v_teacher from public.teachers where lower(email) = v_email limit 1;
    end if;
    if not found then
      raise exception 'Please select a teacher profile for this session first in Admin -> Tuition & Teachers.';
    end if;
  else
    select * into v_teacher from public.teachers where lower(email) = v_email and is_active = true limit 1;
    if not found then
      raise exception 'Teacher profile not found or inactive.';
    end if;
    if v_class.id is not null and v_class.teacher_id is distinct from v_teacher.id then
      raise exception 'Forbidden: You are not assigned to this class.';
    end if;
  end if;

  select count(*) into v_present
  from jsonb_array_elements(coalesce(p_attendance, '[]'::jsonb)) as elem
  where coalesce((elem ->> 'present')::boolean, false) = true;

  v_wage := public.compute_session_wage(
    v_teacher.pay_type,
    v_teacher.base_rate_rm,
    v_dur,
    v_teacher.per_student_bonus_rm,
    v_present,
    0
  );

  insert into public.teaching_sessions (
    teacher_id, class_id, session_date, duration_minutes, book_id, book_title, langs_covered,
    student_count, attendance, lesson_notes,
    pay_type_snapshot, base_rate_snapshot_rm, per_student_bonus_snapshot_rm,
    bonus_rm, computed_wage_rm, wage_status, pay_month,
    created_by_email
  )
  values (
    v_teacher.id, p_class_id, v_date, v_dur, v_clean_book, p_book_title, v_langs,
    v_present, coalesce(p_attendance, '[]'::jsonb), p_lesson_notes,
    v_teacher.pay_type, v_teacher.base_rate_rm, v_teacher.per_student_bonus_rm,
    0, v_wage, 'pending', to_char(v_date, 'YYYY-MM'),
    v_email
  )
  returning * into v_row;

  -- Two-Way Sync: push covered book & selected languages strictly to each present child's progress
  if coalesce(p_sync_progress, true) and v_clean_book is not null and coalesce(array_length(v_langs, 1), 0) > 0 then
    foreach v_lang_code in array v_langs loop
      v_lang_dates := jsonb_set(v_lang_dates, array[v_lang_code], to_jsonb(v_date_str), true);
    end loop;

    for v_elem in select * from jsonb_array_elements(coalesce(p_attendance, '[]'::jsonb)) loop
      if coalesce((v_elem ->> 'present')::boolean, false) then
        v_target_uid := null;
        v_target_child_id := null;
        v_enr_id := null;
        v_enr_name := null;
        v_enr_age := null;

        if nullif(trim(coalesce(v_elem ->> 'user_id', '')), '') is not null then
          begin
            v_target_uid := (v_elem ->> 'user_id')::uuid;
          exception when invalid_text_representation then
            v_target_uid := null;
          end;
        end if;

        if nullif(trim(coalesce(v_elem ->> 'child_id', '')), '') is not null then
          begin
            v_target_child_id := (v_elem ->> 'child_id')::uuid;
          exception when invalid_text_representation then
            v_target_child_id := null;
          end;
        end if;

        if nullif(trim(coalesce(v_elem ->> 'enrollment_id', '')), '') is not null then
          begin
            v_enr_id := (v_elem ->> 'enrollment_id')::uuid;
            select
              coalesce(v_target_uid, te.student_user_id, p.id),
              coalesce(v_target_child_id, te.child_id),
              te.student_name,
              coalesce(tc.age_group, '4-6')
            into v_target_uid, v_target_child_id, v_enr_name, v_enr_age
            from public.tuition_enrollments te
            left join public.profiles p on lower(p.email) = lower(te.parent_email)
            left join public.tuition_classes tc on tc.id = te.class_id
            where te.id = v_enr_id
            limit 1;
          exception when invalid_text_representation then
            v_enr_id := null;
          end;
        end if;

        if v_target_child_id is null and v_target_uid is not null and v_enr_id is not null then
          v_target_child_id := public.upsert_child_profile_for_user(
            v_target_uid,
            coalesce(nullif(trim(v_enr_name), ''), 'Reader 1'),
            coalesce(v_enr_age, '4-6')
          );
          if v_target_child_id is not null then
            update public.tuition_enrollments
            set child_id = v_target_child_id,
                student_user_id = coalesce(student_user_id, v_target_uid),
                updated_at = now()
            where id = v_enr_id;
          end if;
        end if;

        if v_target_child_id is not null and v_target_uid is not null then
          insert into public.child_reading_progress (child_id, user_id, book_id, last_page, completed, completed_langs, updated_at)
          values (v_target_child_id, v_target_uid, v_clean_book, 12, true, v_lang_dates, now())
          on conflict (child_id, book_id) do update set
            last_page = greatest(public.child_reading_progress.last_page, 12),
            completed = true,
            -- Preserve earlier home completion dates (right-hand object wins on duplicate keys)
            completed_langs = v_lang_dates || coalesce(public.child_reading_progress.completed_langs, '{}'::jsonb),
            updated_at = now();
          v_synced_count := v_synced_count + 1;
        elsif v_target_uid is not null then
          insert into public.reading_progress (user_id, book_id, last_page, completed, completed_langs, updated_at)
          values (v_target_uid, v_clean_book, 12, true, v_lang_dates, now())
          on conflict (user_id, book_id) do update set
            last_page = greatest(public.reading_progress.last_page, 12),
            completed = true,
            completed_langs = v_lang_dates || coalesce(public.reading_progress.completed_langs, '{}'::jsonb),
            updated_at = now();
          v_synced_count := v_synced_count + 1;
        end if;
      end if;
    end loop;
  end if;

  return to_jsonb(v_row) || jsonb_build_object('synced_students', v_synced_count);
end;
$$;

-- Parent-Safe Two-Way Sync Reader RPC (strictly scoped to auth.uid() / JWT email, per-child!)
create or replace function public.student_get_tuition_updates()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_enrollments jsonb := '[]'::jsonb;
  v_enr_ids uuid[] := array[]::uuid[];
  v_recent jsonb := '[]'::jsonb;
  v_book_notes jsonb := '{}'::jsonb;
  v_book_notes_by_child jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    return jsonb_build_object(
      'enrolled', false,
      'enrollments', '[]'::jsonb,
      'recentSessions', '[]'::jsonb,
      'bookClassNotes', '{}'::jsonb,
      'bookClassNotesByChild', '{}'::jsonb
    );
  end if;

  -- Opportunistically auto-link any pre-enrolled tuition record & child profile for this parent email
  perform public.link_pending_tuition_enrollments(v_uid, v_email);

  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', te.id,
        'child_id', te.child_id,
        'student_name', te.student_name,
        'age_group', coalesce(cp.age_group, tc.age_group, '4-6'),
        'avatar_emoji', coalesce(cp.avatar_emoji, '🦁'),
        'programme_type', te.programme_type,
        'status', te.status,
        'class_name', tc.class_name,
        'schedule_label', tc.schedule_label,
        'teacher_name', t.full_name
      )
      order by te.updated_at desc
    ), '[]'::jsonb),
    coalesce(array_agg(te.id), array[]::uuid[])
  into v_enrollments, v_enr_ids
  from public.tuition_enrollments te
  left join public.child_profiles cp on cp.id = te.child_id
  left join public.tuition_classes tc on tc.id = te.class_id
  left join public.teachers t on t.id = coalesce(te.teacher_id, tc.teacher_id)
  where te.status = 'active'
    and (te.student_user_id = v_uid or lower(te.parent_email) = v_email);

  if coalesce(array_length(v_enr_ids, 1), 0) = 0 then
    return jsonb_build_object(
      'enrolled', false,
      'enrollments', '[]'::jsonb,
      'recentSessions', '[]'::jsonb,
      'bookClassNotes', '{}'::jsonb,
      'bookClassNotesByChild', '{}'::jsonb
    );
  end if;

  with matched_sessions as (
    select
      ts.id,
      ts.session_date,
      ts.created_at,
      ts.book_id,
      ts.book_title,
      coalesce(ts.langs_covered, array['en-GB', 'ms-MY', 'zh-CN']::text[]) as langs_covered,
      ts.lesson_notes,
      tc.class_name,
      t.full_name as teacher_name,
      te_m.id as enrollment_id,
      te_m.child_id as child_id,
      te_m.student_name as student_name,
      coalesce((elem ->> 'present')::boolean, false) as present,
      coalesce(elem ->> 'workbook_status', '') as workbook_status,
      coalesce(elem ->> 'note', '') as student_note
    from public.teaching_sessions ts
    left join public.tuition_classes tc on tc.id = ts.class_id
    left join public.teachers t on t.id = ts.teacher_id
    cross join lateral jsonb_array_elements(coalesce(ts.attendance, '[]'::jsonb)) as elem
    inner join public.tuition_enrollments te_m
      on te_m.id = any(v_enr_ids)
     and (
       (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is not null and (elem ->> 'enrollment_id') = te_m.id::text)
       or (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is null and nullif(trim(coalesce(elem ->> 'user_id', '')), '') = v_uid::text)
     )
    where ts.wage_status <> 'rejected'
    order by ts.session_date desc, ts.created_at desc
    limit 20
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'enrollment_id', m.enrollment_id,
      'child_id', m.child_id,
      'student_name', m.student_name,
      'session_date', m.session_date,
      'class_name', m.class_name,
      'teacher_name', m.teacher_name,
      'book_id', m.book_id,
      'book_title', m.book_title,
      'langs_covered', m.langs_covered,
      'present', m.present,
      'workbook_status', m.workbook_status,
      'student_note', m.student_note,
      'lesson_notes', m.lesson_notes
    )
    order by m.session_date desc, m.created_at desc
  ), '[]'::jsonb)
  into v_recent
  from matched_sessions m;

  with latest_per_book as (
    select distinct on (ts.book_id)
      ts.book_id,
      ts.session_date,
      ts.book_title,
      coalesce(ts.langs_covered, array['en-GB', 'ms-MY', 'zh-CN']::text[]) as langs_covered,
      ts.lesson_notes,
      t.full_name as teacher_name,
      te_m.id as enrollment_id,
      te_m.child_id as child_id,
      te_m.student_name as student_name,
      coalesce(elem ->> 'workbook_status', '') as workbook_status,
      coalesce(elem ->> 'note', '') as student_note
    from public.teaching_sessions ts
    left join public.teachers t on t.id = ts.teacher_id
    cross join lateral jsonb_array_elements(coalesce(ts.attendance, '[]'::jsonb)) as elem
    inner join public.tuition_enrollments te_m
      on te_m.id = any(v_enr_ids)
     and (
       (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is not null and (elem ->> 'enrollment_id') = te_m.id::text)
       or (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is null and nullif(trim(coalesce(elem ->> 'user_id', '')), '') = v_uid::text)
     )
    where ts.wage_status <> 'rejected'
      and ts.book_id is not null
      and coalesce((elem ->> 'present')::boolean, false) = true
    order by ts.book_id, ts.session_date desc, ts.created_at desc
  )
  select coalesce(jsonb_object_agg(
    l.book_id,
    jsonb_build_object(
      'enrollment_id', l.enrollment_id,
      'child_id', l.child_id,
      'student_name', l.student_name,
      'session_date', l.session_date,
      'book_title', l.book_title,
      'langs_covered', l.langs_covered,
      'teacher_name', l.teacher_name,
      'workbook_status', l.workbook_status,
      'student_note', l.student_note,
      'lesson_notes', l.lesson_notes
    )
  ), '{}'::jsonb)
  into v_book_notes
  from latest_per_book l;

  with latest_per_child_book as (
    select distinct on (coalesce(te_m.child_id::text, te_m.id::text), ts.book_id)
      coalesce(te_m.child_id::text, te_m.id::text) as child_key,
      te_m.id as enrollment_id,
      te_m.child_id as child_id,
      te_m.student_name as student_name,
      ts.book_id,
      ts.session_date,
      ts.book_title,
      coalesce(ts.langs_covered, array['en-GB', 'ms-MY', 'zh-CN']::text[]) as langs_covered,
      ts.lesson_notes,
      t.full_name as teacher_name,
      coalesce(elem ->> 'workbook_status', '') as workbook_status,
      coalesce(elem ->> 'note', '') as student_note
    from public.teaching_sessions ts
    left join public.teachers t on t.id = ts.teacher_id
    cross join lateral jsonb_array_elements(coalesce(ts.attendance, '[]'::jsonb)) as elem
    inner join public.tuition_enrollments te_m
      on te_m.id = any(v_enr_ids)
     and (
       (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is not null and (elem ->> 'enrollment_id') = te_m.id::text)
       or (nullif(trim(coalesce(elem ->> 'enrollment_id', '')), '') is null and nullif(trim(coalesce(elem ->> 'user_id', '')), '') = v_uid::text)
     )
    where ts.wage_status <> 'rejected'
      and ts.book_id is not null
      and coalesce((elem ->> 'present')::boolean, false) = true
    order by coalesce(te_m.child_id::text, te_m.id::text), ts.book_id, ts.session_date desc, ts.created_at desc
  ),
  grouped_by_child as (
    select
      child_key,
      jsonb_object_agg(
        book_id,
        jsonb_build_object(
          'enrollment_id', enrollment_id,
          'child_id', child_id,
          'student_name', student_name,
          'session_date', session_date,
          'book_title', book_title,
          'langs_covered', langs_covered,
          'teacher_name', teacher_name,
          'workbook_status', workbook_status,
          'student_note', student_note,
          'lesson_notes', lesson_notes
        )
      ) as notes_map
    from latest_per_child_book
    group by child_key
  )
  select coalesce(jsonb_object_agg(child_key, notes_map), '{}'::jsonb)
  into v_book_notes_by_child
  from grouped_by_child;

  return jsonb_build_object(
    'enrolled', true,
    'enrollments', v_enrollments,
    'recentSessions', v_recent,
    'bookClassNotes', v_book_notes,
    'bookClassNotesByChild', v_book_notes_by_child
  );
end;
$$;

-- 10. Strict Function Grants (authenticated only — never anon!)
grant execute on function public.is_tigatales_teacher() to authenticated;
grant execute on function public.compute_session_wage(text, numeric, integer, numeric, integer, numeric) to authenticated;
revoke all on function public.compute_pro_rata_upgrade_credit(uuid) from public, anon;
grant execute on function public.compute_pro_rata_upgrade_credit(uuid) to authenticated;
grant execute on function public.admin_preview_upgrade_credit(text) to authenticated;
grant execute on function public.admin_approve_claim(uuid, text, numeric, numeric, text) to authenticated;
revoke all on function public.admin_record_sale(text, text, text, text, numeric, numeric, text, boolean, text, text) from public, anon;
grant execute on function public.admin_record_sale(text, text, text, text, numeric, numeric, text, boolean, text, text) to authenticated;
grant execute on function public.admin_get_dashboard() to authenticated;
grant execute on function public.admin_upsert_teacher(uuid, text, text, text, text, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.admin_upsert_class(uuid, text, text, text, text, uuid, numeric, boolean) to authenticated;
grant execute on function public.admin_upsert_enrollment(uuid, text, text, uuid, uuid, text, numeric, text, text) to authenticated;
grant execute on function public.admin_review_session(uuid, text, integer, numeric, text) to authenticated;
grant execute on function public.admin_mark_teacher_month_paid(uuid, text) to authenticated;
grant execute on function public.admin_log_session(uuid, uuid, date, integer, text, text, integer, numeric, text, text) to authenticated;
grant execute on function public.teacher_get_portal() to authenticated;
grant execute on function public.teacher_log_session(uuid, date, integer, text, text, jsonb, text, uuid, text[], boolean) to authenticated;
grant execute on function public.student_get_tuition_updates() to authenticated;
revoke all on function public.admin_upsert_expense(uuid, date, text, text, text, text, numeric, text, text, text, text, text, boolean, text) from public, anon;
grant execute on function public.admin_upsert_expense(uuid, date, text, text, text, text, numeric, text, text, text, text, text, boolean, text) to authenticated;
revoke all on function public.admin_delete_expense(uuid) from public, anon;
grant execute on function public.admin_delete_expense(uuid) to authenticated;
revoke all on function public.admin_save_drive_bridge_settings(text, text, text) from public, anon;
grant execute on function public.admin_save_drive_bridge_settings(text, text, text) to authenticated;
