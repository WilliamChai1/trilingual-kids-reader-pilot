-- ============================================================================
-- TigaTales™ v2.1.0 — Private Admin Console, Live Vouchers & Dekaixuan Sales Ledger
-- ============================================================================
-- HOW TO RUN (One-time, ~15 seconds):
-- 1. Open your TigaTales Supabase Dashboard -> SQL Editor -> New Query
-- 2. Paste this entire file.
-- 3. Replace 'YOUR_ADMIN_GMAIL@gmail.com' on LINE 27 with YOUR exact Google login email!
-- 4. Click RUN.
--
-- SECURITY GUARANTEE:
-- Every admin table and RPC checks `public.is_tigatales_admin()` server-side in Postgres.
-- Even if another logged-in user opens /admin.html or calls the REST API directly,
-- Postgres returns 403 Forbidden / empty results — ONLY your email has access!
-- ============================================================================

-- 1. Admin Whitelist Table (ONLY editable from Supabase SQL Editor / Table Editor)
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
-- Zero client-side policies on admin_users: nobody can read or modify the whitelist via API!

-- >>> IMPORTANT: REPLACE WITH YOUR EXACT GOOGLE SIGN-IN EMAIL BEFORE CLICKING RUN <<<
insert into public.admin_users (email)
values (lower('YOUR_ADMIN_GMAIL@gmail.com'))
on conflict (email) do nothing;

-- Server-side Admin Check Helper (checks authenticated JWT email against admin_users)
create or replace function public.is_tigatales_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

grant execute on function public.is_tigatales_admin() to authenticated;

-- Ensure v2.0.0 midnight helper exists (idempotent)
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

-- Ensure completed_langs & payment_claims exist even if upgrade_v2.sql wasn't run yet
alter table public.reading_progress
  add column if not exists completed_langs jsonb not null default '{}'::jsonb;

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

alter table public.payment_claims enable row level security;

drop policy if exists "payment_claims_select_own" on public.payment_claims;
create policy "payment_claims_select_own"
  on public.payment_claims for select
  using (auth.uid() = user_id or public.is_tigatales_admin());

drop policy if exists "payment_claims_insert_own" on public.payment_claims;
create policy "payment_claims_insert_own"
  on public.payment_claims for insert
  with check (auth.uid() = user_id and status = 'pending');

-- 2. Dynamic Vouchers Table (Managed from Private Admin Console)
create table if not exists public.vouchers (
  code text primary key,
  label text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  max_discount_rm numeric(10, 2),
  min_spend_rm numeric(10, 2) not null default 0,
  max_uses integer, -- null = unlimited uses
  used_count integer not null default 0,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vouchers enable row level security;
-- No direct table SELECT for normal users (prevents scraping all secret voucher codes!).
-- Instead, parents validate a specific code via the safe RPC `validate_voucher_code(p_code, p_amount)`.

-- Seed starter margin-safe vouchers (you can edit/delete/add unlimited vouchers in Admin Console)
insert into public.vouchers (code, label, discount_type, discount_value, max_discount_rm, min_spend_rm, max_uses, is_active)
values
  ('LAUNCH10',  '10% Launch Discount',          'percent', 10, 30,  30,  null, true),
  ('FAMILY15',  'RM 15 Off 6M / 12M Plans',     'fixed',   15, 15,  150, null, true),
  ('TIGA25',    'RM 25 Off Annual Plan',        'fixed',   25, 25,  280, null, true),
  ('FOUNDER30', '30% Founding Family Annual',   'percent', 30, 90,  280, 100,  true)
on conflict (code) do nothing;

-- Public-safe single-code validator RPC (parents can check ONE code they typed, cannot list all codes!)
create or replace function public.validate_voucher_code(
  p_code text,
  p_plan_amount_rm numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.vouchers%rowtype;
  v_discount numeric(10, 2) := 0;
begin
  select * into v
  from public.vouchers
  where upper(code) = upper(trim(coalesce(p_code, '')));

  if not found or not v.is_active then
    return jsonb_build_object('valid', false, 'reason', 'Invalid or inactive voucher code.');
  end if;

  if v.expires_at is not null and v.expires_at < now() then
    return jsonb_build_object('valid', false, 'reason', 'This voucher code has expired.');
  end if;

  if v.max_uses is not null and v.used_count >= v.max_uses then
    return jsonb_build_object('valid', false, 'reason', 'This voucher has reached its redemption limit.');
  end if;

  if coalesce(p_plan_amount_rm, 0) < v.min_spend_rm then
    return jsonb_build_object(
      'valid', false,
      'reason', format('Code %s requires a minimum plan of RM %s.', v.code, trim(to_char(v.min_spend_rm, 'FM999990.00')))
    );
  end if;

  if v.discount_type = 'percent' then
    v_discount := round((p_plan_amount_rm * v.discount_value / 100.0)::numeric, 2);
  else
    v_discount := v.discount_value;
  end if;

  if v.max_discount_rm is not null and v_discount > v.max_discount_rm then
    v_discount := v.max_discount_rm;
  end if;

  if v_discount > p_plan_amount_rm then
    v_discount := p_plan_amount_rm;
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v.code,
    'label', v.label,
    'type', v.discount_type,
    'value', v.discount_value,
    'maxDiscountRm', v.max_discount_rm,
    'minSpendRm', v.min_spend_rm,
    'discountRm', v_discount,
    'finalAmountRm', greatest(0, round((p_plan_amount_rm - v_discount)::numeric, 2))
  );
end;
$$;

grant execute on function public.validate_voucher_code(text, numeric) to authenticated, anon;

-- 3. Sales & Monthly Dekaixuan Settlement Ledger
create table if not exists public.sales_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  claim_id uuid references public.payment_claims(id) on delete set null,
  customer_email text not null,
  plan_id text not null,
  plan_label text not null,
  plan_days integer not null default 30,
  gross_amount_rm numeric(10, 2) not null,
  voucher_code text,
  discount_rm numeric(10, 2) not null default 0,
  net_paid_rm numeric(10, 2) not null,
  payment_channel text not null default 'dekaixuan_fpx'
    check (payment_channel in ('dekaixuan_fpx', 'dekaixuan_card', 'direct_duitnow')),
  gateway_fee_rm numeric(10, 2) not null default 0,
  commission_rate_pct numeric(5, 2) not null default 20.00,
  commission_rm numeric(10, 2) not null default 0,
  net_payable_to_creator_rm numeric(10, 2) not null,
  invoice_month text not null, -- Format: 'YYYY-MM' in Asia/Kuala_Lumpur (e.g. '2026-12')
  payout_status text not null default 'unbilled'
    check (payout_status in ('unbilled', 'invoiced', 'paid')),
  paid_at timestamptz not null default now(),
  settled_at timestamptz,
  notes text
);

create index if not exists idx_sales_invoice_month
  on public.sales_transactions (invoice_month, paid_at desc);

alter table public.sales_transactions enable row level security;
-- Zero direct public access; strictly accessed via admin RPCs below!

-- ============================================================================
-- 4. ADMIN-ONLY SECURE RPCs (ALL verify `public.is_tigatales_admin()` first!)
-- ============================================================================

-- 4A. Fetch complete Admin Dashboard payload in one lightweight call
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
    'profiles', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'email', p.email,
          'subscription_status', p.subscription_status,
          'plan_name', p.plan_name,
          'max_devices', p.max_devices,
          'created_at', p.created_at,
          'expires_at', p.expires_at,
          'active_devices', (select count(*) from public.device_sessions ds where ds.user_id = p.id)
        )
        order by p.created_at desc
      )
      from public.profiles p
    ), '[]'::jsonb)
  );
end;
$$;

-- 4B. Create or Update a Voucher
create or replace function public.admin_upsert_voucher(
  p_code text,
  p_label text,
  p_discount_type text,
  p_discount_value numeric,
  p_max_discount_rm numeric default null,
  p_min_spend_rm numeric default 0,
  p_max_uses integer default null,
  p_is_active boolean default true,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_row public.vouchers%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  if length(v_code) < 3 then
    raise exception 'Voucher code must be at least 3 characters.';
  end if;

  insert into public.vouchers (
    code, label, discount_type, discount_value, max_discount_rm,
    min_spend_rm, max_uses, is_active, expires_at, updated_at
  )
  values (
    v_code, trim(p_label), p_discount_type, p_discount_value, p_max_discount_rm,
    coalesce(p_min_spend_rm, 0), p_max_uses, coalesce(p_is_active, true), p_expires_at, now()
  )
  on conflict (code) do update set
    label = excluded.label,
    discount_type = excluded.discount_type,
    discount_value = excluded.discount_value,
    max_discount_rm = excluded.max_discount_rm,
    min_spend_rm = excluded.min_spend_rm,
    max_uses = excluded.max_uses,
    is_active = excluded.is_active,
    expires_at = excluded.expires_at,
    updated_at = now()
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

-- 4C. Delete a Voucher
create or replace function public.admin_delete_voucher(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  delete from public.vouchers where upper(code) = upper(trim(p_code));
  return found;
end;
$$;

-- 4D. 1-Click Approve Payment Claim -> Activates Account (12 AM MYT) + Logs Sale + Counts Voucher!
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
  v_gw numeric(10, 2);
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

  v_days := case v_claim.plan_id
    when '1m'  then 30
    when '3m'  then 90
    when '6m'  then 180
    when '12m' then 365
    else 30
  end;

  -- Default Malaysian gateway fees & Dekaixuan 20% commission
  v_gw := coalesce(p_gateway_fee_rm, case p_payment_channel
    when 'dekaixuan_fpx'  then 1.50
    when 'dekaixuan_card' then round((v_claim.final_amount_rm * 0.025)::numeric, 2)
    else 0.00
  end);

  v_comm_pct := coalesce(p_commission_pct, case
    when p_payment_channel like 'dekaixuan_%' then 20.00
    else 0.00
  end);

  v_comm_rm := round((v_claim.final_amount_rm * v_comm_pct / 100.0)::numeric, 2);
  v_net_creator := greatest(0, round((v_claim.final_amount_rm - v_gw - v_comm_rm)::numeric, 2));

  -- 1. Activate subscriber profile until 12:00 AM MYT of next day after plan period
  update public.profiles
  set
    subscription_status = 'active',
    plan_name = v_claim.plan_label || ' Family Pass',
    expires_at = public.myt_end_midnight(greatest(expires_at, now()), v_days),
    updated_at = now()
  where id = v_claim.user_id;

  -- 2. Mark claim approved
  update public.payment_claims
  set status = 'approved', notes = coalesce(p_notes, notes)
  where id = v_claim.id;

  -- 3. Increment voucher usage counter if used
  if v_claim.voucher_code is not null and length(trim(v_claim.voucher_code)) > 0 then
    update public.vouchers
    set used_count = used_count + 1, updated_at = now()
    where upper(code) = upper(trim(v_claim.voucher_code));
  end if;

  -- 4. Insert sales ledger transaction for monthly Dekaixuan invoicing
  insert into public.sales_transactions (
    user_id, claim_id, customer_email, plan_id, plan_label, plan_days,
    gross_amount_rm, voucher_code, discount_rm, net_paid_rm,
    payment_channel, gateway_fee_rm, commission_rate_pct, commission_rm,
    net_payable_to_creator_rm, invoice_month, payout_status, notes
  )
  values (
    v_claim.user_id, v_claim.id, v_claim.email, v_claim.plan_id, v_claim.plan_label, v_days,
    v_claim.original_amount_rm, v_claim.voucher_code, v_claim.discount_rm, v_claim.final_amount_rm,
    p_payment_channel, v_gw, v_comm_pct, v_comm_rm,
    v_net_creator, v_month, 'unbilled', p_notes
  )
  returning * into v_sale;

  return to_jsonb(v_sale);
end;
$$;

-- 4E. Reject a Pending Claim
create or replace function public.admin_reject_claim(p_claim_id uuid, p_notes text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;
  update public.payment_claims
  set status = 'rejected', notes = coalesce(p_notes, notes)
  where id = p_claim_id and status = 'pending';
  return found;
end;
$$;

-- 4F. Record a Direct / Offline / WhatsApp Sale & Auto-Activate Subscriber in 1 Click
create or replace function public.admin_record_sale(
  p_email text,
  p_plan_id text,
  p_voucher_code text default null,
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
  v_clean_email text := lower(trim(coalesce(p_email, '')));
  v_profile public.profiles%rowtype;
  v_plan_label text;
  v_days integer;
  v_gross numeric(10, 2);
  v_discount numeric(10, 2) := 0;
  v_net_paid numeric(10, 2);
  v_vcheck jsonb;
  v_used_code text := null;
  v_gw numeric(10, 2);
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
    when '1m'  then v_plan_label := '1 Month';   v_days := 30;  v_gross := 30.00;
    when '3m'  then v_plan_label := '3 Months';  v_days := 90;  v_gross := 85.00;
    when '6m'  then v_plan_label := '6 Months';  v_days := 180; v_gross := 160.00;
    when '12m' then v_plan_label := '12 Months'; v_days := 365; v_gross := 300.00;
    else raise exception 'Invalid plan_id (%). Use 1m, 3m, 6m, or 12m.', p_plan_id;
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

  v_net_paid := greatest(0, round((v_gross - v_discount)::numeric, 2));

  v_gw := coalesce(p_gateway_fee_rm, case p_payment_channel
    when 'dekaixuan_fpx'  then 1.50
    when 'dekaixuan_card' then round((v_net_paid * 0.025)::numeric, 2)
    else 0.00
  end);

  v_comm_pct := coalesce(p_commission_pct, case
    when p_payment_channel like 'dekaixuan_%' then 20.00
    else 0.00
  end);

  v_comm_rm := round((v_net_paid * v_comm_pct / 100.0)::numeric, 2);
  v_net_creator := greatest(0, round((v_net_paid - v_gw - v_comm_rm)::numeric, 2));

  select * into v_profile from public.profiles where lower(email) = v_clean_email limit 1;
  if found then
    update public.profiles
    set
      subscription_status = 'active',
      plan_name = v_plan_label || ' Family Pass',
      expires_at = public.myt_end_midnight(greatest(expires_at, now()), v_days),
      updated_at = now()
    where id = v_profile.id;
  end if;

  insert into public.sales_transactions (
    user_id, customer_email, plan_id, plan_label, plan_days,
    gross_amount_rm, voucher_code, discount_rm, net_paid_rm,
    payment_channel, gateway_fee_rm, commission_rate_pct, commission_rm,
    net_payable_to_creator_rm, invoice_month, payout_status, notes
  )
  values (
    v_profile.id, v_clean_email, p_plan_id, v_plan_label, v_days,
    v_gross, v_used_code, v_discount, v_net_paid,
    p_payment_channel, v_gw, v_comm_pct, v_comm_rm,
    v_net_creator, v_month, 'unbilled', p_notes
  )
  returning * into v_sale;

  return to_jsonb(v_sale);
end;
$$;

-- 4G. Quick Subscriber Update (Grant Lifetime VIP, Extend, or Revoke in 1 Click)
create or replace function public.admin_update_profile(
  p_user_id uuid,
  p_status text,
  p_plan_name text,
  p_max_devices integer,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.profiles%rowtype;
begin
  if not public.is_tigatales_admin() then
    raise exception 'Forbidden: Admin access only';
  end if;

  update public.profiles
  set
    subscription_status = p_status,
    plan_name = p_plan_name,
    max_devices = greatest(1, least(5, coalesce(p_max_devices, 2))),
    expires_at = p_expires_at,
    updated_at = now()
  where id = p_user_id
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

-- 4H. Mark All Dekaixuan Sales for a Month as Invoiced / Paid
create or replace function public.admin_mark_month_payout(
  p_invoice_month text,
  p_payout_status text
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

  if p_payout_status not in ('unbilled', 'invoiced', 'paid') then
    raise exception 'Invalid payout status';
  end if;

  update public.sales_transactions
  set
    payout_status = p_payout_status,
    settled_at = case when p_payout_status = 'paid' then now() else settled_at end
  where invoice_month = p_invoice_month
    and payment_channel like 'dekaixuan_%';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.admin_get_dashboard() to authenticated;
grant execute on function public.admin_upsert_voucher(text, text, text, numeric, numeric, numeric, integer, boolean, timestamptz) to authenticated;
grant execute on function public.admin_delete_voucher(text) to authenticated;
grant execute on function public.admin_approve_claim(uuid, text, numeric, numeric, text) to authenticated;
grant execute on function public.admin_reject_claim(uuid, text) to authenticated;
grant execute on function public.admin_record_sale(text, text, text, text, numeric, numeric, text) to authenticated;
grant execute on function public.admin_update_profile(uuid, text, text, integer, timestamptz) to authenticated;
grant execute on function public.admin_mark_month_payout(text, text) to authenticated;
