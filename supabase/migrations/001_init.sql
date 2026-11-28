-- LedView v1.0 PostgreSQL schema and Row Level Security policies

create extension if not exists "pgcrypto";

-- 1. User profiles & active plan tier
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  company_name text,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro')),
  razorpay_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. Saved projects (.ledview schema v2+)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  schema_version integer not null default 2,
  project_json jsonb not null,
  preview_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_user_updated on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

create policy "projects_select_own"
  on public.projects for select
  using (auth.uid() = user_id);

create policy "projects_insert_own"
  on public.projects for insert
  with check (auth.uid() = user_id);

create policy "projects_update_own"
  on public.projects for update
  using (auth.uid() = user_id);

create policy "projects_delete_own"
  on public.projects for delete
  using (auth.uid() = user_id);

-- 3. Server-side customer share links (unguessable >=128-bit IDs, cost-stripped payload)
create table if not exists public.shares (
  id text primary key check (char_length(id) >= 22),
  user_id uuid references auth.users (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  dealer_email text,
  title text not null,
  photo_path text,
  public_payload jsonb not null,
  revoked boolean not null default false,
  expires_at timestamptz not null,
  view_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_shares_user_created on public.shares (user_id, created_at desc);

alter table public.shares enable row level security;

create policy "shares_owner_all"
  on public.shares for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Public reads go strictly through the server route handler /api/share/[id]
-- so expired, revoked, dealer_email and any internal cost fields are never exposed directly.

-- 4. Client approval decisions
create table if not exists public.share_approvals (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.shares (id) on delete cascade,
  decision text not null check (decision in ('approved', 'changes')),
  reviewer_name text not null,
  comment text not null default '',
  submitted_at timestamptz not null default now()
);

alter table public.share_approvals enable row level security;

create policy "approvals_owner_select"
  on public.share_approvals for select
  using (
    exists (
      select 1 from public.shares s
      where s.id = share_approvals.share_id and s.user_id = auth.uid()
    )
  );

-- 5. Subscriptions (Razorpay or swapped provider)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  provider_subscription_id text unique not null,
  plan_id text not null,
  plan_tier text not null check (plan_tier in ('free', 'pro')),
  status text not null,
  current_end timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

create policy "subscriptions_owner_select"
  on public.subscriptions for select
  using (auth.uid() = user_id);

-- 6. Webhook idempotency table (server-only via service role)
create table if not exists public.webhook_events (
  event_id text primary key,
  provider text not null,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.webhook_events enable row level security;

-- 7. Privacy-friendly funnel telemetry (no PII or raw filenames)
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  milestone text not null,
  session_id text,
  elapsed_sec numeric,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.analytics_events enable row level security;

-- 8. Waitlist signups
create table if not exists public.waitlist_signups (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.waitlist_signups enable row level security;

-- 9. Private storage bucket for compressed site photos and project backups
insert into storage.buckets (id, name, public)
values ('ledview-assets', 'ledview-assets', false)
on conflict (id) do nothing;

create policy "storage_owner_rw"
  on storage.objects for all
  using (bucket_id = 'ledview-assets' and auth.uid() = owner)
  with check (bucket_id = 'ledview-assets' and auth.uid() = owner);
