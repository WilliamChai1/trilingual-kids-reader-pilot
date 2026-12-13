-- ============================================================================
-- TigaTales™ v2.0.0 — Non-Breaking Supabase Upgrade Migration
-- ============================================================================
-- Safe to run on your existing TigaTales Supabase project (ygsfhlhsahjfvmmhpxoe).
-- Preserves all existing profiles, Lifetime Passes, device sessions, and progress!
--
-- Adds:
-- 1. Per-language completion dates (`completed_langs` JSONB on `reading_progress`)
-- 2. Default 12:00 AM MYT (Asia/Kuala_Lumpur) next-day midnight expiry helper
-- 3. `subscribed_at` / `created_at` returned in session RPCs for the Account screen
-- 4. `payment_claims` table for 24-hour post-payment approval countdown & vouchers
-- ============================================================================

-- 1. Add per-language completion date map to reading_progress (e.g. {"en-GB":"2026-12-13"})
alter table public.reading_progress
  add column if not exists completed_langs jsonb not null default '{}'::jsonb;

-- 2. Helper: Compute 12:00 AM (Midnight MYT) of the day AFTER N days
-- Example: Subscribe for 30 days on 13 Dec -> ends 13 Jan 12:00 AM MYT (covers full 30 days!)
create or replace function public.myt_end_midnight(p_base timestamptz, p_days integer)
returns timestamptz
language sql
immutable
as $$
  select (
    (date_trunc('day', (p_base at time zone 'Asia/Kuala_Lumpur')) + make_interval(days => p_days + 1))
    at time zone 'Asia/Kuala_Lumpur'
  );
$$;

-- 3. Update new-user 7-day trial trigger so trials also end cleanly at 12:00 AM MYT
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
  return new;
end;
$$;

-- 4. Payment Claims Table (tracks manual transfers / WhatsApp receipts + 24h approval countdown)
create table if not exists public.payment_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  plan_id text not null,
  plan_label text not null,
  original_amount_rm numeric(10, 2) not null,
  voucher_code text,
  discount_rm numeric(10, 2) not null default 0,
  final_amount_rm numeric(10, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  approval_deadline_at timestamptz not null default (now() + interval '24 hours'),
  notes text
);

create index if not exists idx_payment_claims_user_submitted
  on public.payment_claims (user_id, submitted_at desc);

alter table public.payment_claims enable row level security;

drop policy if exists "payment_claims_select_own" on public.payment_claims;
create policy "payment_claims_select_own"
  on public.payment_claims for select
  using (auth.uid() = user_id);

drop policy if exists "payment_claims_insert_own" on public.payment_claims;
create policy "payment_claims_insert_own"
  on public.payment_claims for insert
  with check (auth.uid() = user_id and status = 'pending');

-- 5. Update register_device_session & verify_device_session to also return created_at (subscribed date)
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

  if v_profile.subscription_status = 'expired' or v_profile.expires_at < now() then
    return jsonb_build_object(
      'ok', false,
      'reason', 'subscription_expired',
      'subscription_status', 'expired',
      'plan_name', v_profile.plan_name,
      'created_at', v_profile.created_at,
      'expires_at', v_profile.expires_at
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
    'expires_at', v_profile.expires_at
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
  if not found or v_profile.subscription_status = 'expired' or v_profile.expires_at < now() then
    return jsonb_build_object(
      'valid', false,
      'reason', 'subscription_expired',
      'plan_name', coalesce(v_profile.plan_name, '7-Day Free Trial'),
      'created_at', coalesce(v_profile.created_at, now()),
      'expires_at', coalesce(v_profile.expires_at, now())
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
    'expires_at', v_profile.expires_at
  );
end;
$$;

-- ============================================================================
-- ADMIN 1-CLICK APPROVAL HELPER (Ends at 12:00 AM MYT of next day!)
-- ============================================================================
-- Example: Approve a 1-Month (30 days) or 12-Month (365 days) subscriber:
--
-- update public.profiles
-- set subscription_status = 'active',
--     plan_name = '12 Months Family Pass',
--     expires_at = public.myt_end_midnight(greatest(expires_at, now()), 365),
--     updated_at = now()
-- where lower(email) = 'parent@gmail.com';
--
-- update public.payment_claims
-- set status = 'approved'
-- where lower(email) = 'parent@gmail.com' and status = 'pending';
