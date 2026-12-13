-- ============================================================================
-- TigaTales™ Trilingual Kids Storybooks — Isolated Supabase Trial Schema
-- ============================================================================
-- IMPORTANT: Run this inside a BRAND-NEW, standalone Supabase project
-- (e.g. "trilingual-kids-reader") — NEVER inside your ZentaLog project!
--
-- Features included:
-- 1. Parent profiles with automatic 7-day Trial on signup (changeable to paid)
-- 2. Strict 2-device concurrent session enforcement (anti account-sharing)
-- 3. Cloud reading progress sync across a family's phone & iPad
-- 4. Row Level Security (RLS) preventing users from self-extending subscriptions
-- ============================================================================

-- 1. Subscriber Profiles Table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial', 'active', 'expired')),
  plan_name text not null default '7-Day Free Trial',
  max_devices integer not null default 2 check (max_devices between 1 and 5),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Active Device Sessions (Enforces max 2 devices per family)
create table if not exists public.device_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id text not null,
  device_label text not null default 'Web Browser',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create index if not exists idx_device_sessions_user_seen
  on public.device_sessions (user_id, last_seen_at desc);

-- 3. Reading Progress per Book
create table if not exists public.reading_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id text not null,
  last_page integer not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

-- 4. Auto-create a 7-day Trial profile when a new parent verifies their Email OTP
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
    now() + interval '7 days'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.device_sessions enable row level security;
alter table public.reading_progress enable row level security;

-- Profiles: Users can ONLY read their own profile (cannot self-upgrade subscription!)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

-- Device sessions: Users can read/delete their own sessions (writes go through secure RPCs)
drop policy if exists "device_sessions_select_own" on public.device_sessions;
create policy "device_sessions_select_own"
  on public.device_sessions for select
  using (auth.uid() = user_id);

drop policy if exists "device_sessions_delete_own" on public.device_sessions;
create policy "device_sessions_delete_own"
  on public.device_sessions for delete
  using (auth.uid() = user_id);

-- Reading progress: Users can read/upsert their own progress
drop policy if exists "reading_progress_select_own" on public.reading_progress;
create policy "reading_progress_select_own"
  on public.reading_progress for select
  using (auth.uid() = user_id);

drop policy if exists "reading_progress_insert_own" on public.reading_progress;
create policy "reading_progress_insert_own"
  on public.reading_progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "reading_progress_update_own" on public.reading_progress;
create policy "reading_progress_update_own"
  on public.reading_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. RPC: Register current device & enforce max_devices limit (kicks oldest device on 3rd login)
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

  -- Fallback if profile row wasn't created yet
  if not found then
    insert into public.profiles (id, email)
    select id, coalesce(email, '') from auth.users where id = v_uid
    returning * into v_profile;
  end if;

  -- Check subscription / trial expiry
  if v_profile.subscription_status = 'expired' or v_profile.expires_at < now() then
    return jsonb_build_object(
      'ok', false,
      'reason', 'subscription_expired',
      'subscription_status', 'expired',
      'plan_name', v_profile.plan_name,
      'expires_at', v_profile.expires_at
    );
  end if;

  -- Upsert this device session
  insert into public.device_sessions (user_id, device_id, device_label, last_seen_at)
  values (v_uid, p_device_id, left(coalesce(p_device_label, 'Web Browser'), 60), now())
  on conflict (user_id, device_id)
  do update set
    device_label = excluded.device_label,
    last_seen_at = now();

  -- Enforce max_devices: keep the newest N devices, remove any older ones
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
    'expires_at', v_profile.expires_at
  );
end;
$$;

-- 7. RPC: Lightweight session check (called on book open / app resume — ~1 KB egress)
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
    'expires_at', v_profile.expires_at
  );
end;
$$;

grant execute on function public.register_device_session(text, text) to authenticated;
grant execute on function public.verify_device_session(text) to authenticated;

-- ============================================================================
-- ADMIN HELPER EXAMPLE (Run manually in SQL Editor when a parent pays monthly)
-- ============================================================================
-- update public.profiles
-- set subscription_status = 'active',
--     plan_name = 'Monthly Family Pass',
--     expires_at = greatest(expires_at, now()) + interval '30 days',
--     updated_at = now()
-- where email = 'parent@example.com';
