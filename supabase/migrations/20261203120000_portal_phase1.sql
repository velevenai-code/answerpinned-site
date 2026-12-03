-- AnswerPinned client portal, phase 1.
-- Users read their own rows. Stripe ids and plan activation are written
-- by Edge Functions with the service role, which bypasses RLS.
-- The free audit is the only plan a signed-in user can insert.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  business_name text check (business_name is null or char_length(business_name) <= 160),
  stripe_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_stripe_customer_idx
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  tier text not null check (tier in ('audit', 'fix', 'keep', 'plus')),
  status text not null check (status in ('pending', 'active', 'past_due', 'inactive', 'canceled')),
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_checkout_session_id text,
  stripe_price_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tier)
);

create index plans_subscription_idx on public.plans (stripe_subscription_id);

create trigger plans_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

create table public.audits (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'complete')),
  summary text,
  updated_at timestamptz not null default now()
);

create trigger audits_updated_at
  before update on public.audits
  for each row execute function public.set_updated_at();

-- A score is never stored by itself. It is derived from these rows and is
-- null until every row for the user is pass or fail. See visibility_score().
create table public.audit_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  check_key text not null check (char_length(check_key) between 1 and 64),
  label text not null check (char_length(label) between 1 and 200),
  status text not null check (status in ('pass', 'fail', 'unknown')),
  weight integer not null check (weight > 0 and weight <= 100),
  note text,
  unique (user_id, check_key)
);

create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null check (kind in ('file', 'link', 'note')),
  url text,
  created_at timestamptz not null default now()
);

create index deliverables_user_created_idx on public.deliverables (user_id, created_at desc);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  author_role text not null default 'client' check (author_role in ('client', 'staff')),
  status text not null default 'open' check (status in ('open', 'reviewed', 'done')),
  created_at timestamptz not null default now()
);

create index requests_user_created_idx on public.requests (user_id, created_at desc);

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index assistant_messages_user_created_idx
  on public.assistant_messages (user_id, created_at desc);

create table public.assistant_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  message_count integer not null default 0 check (message_count >= 0),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  primary key (user_id, period_start)
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.handle_new_user();

-- Same rule as portal/lib/score.js: null unless every check is pass or fail.
create or replace function public.visibility_score(p_user_id uuid)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select case
    when count(*) = 0 then null
    when count(*) filter (where status not in ('pass', 'fail')) > 0 then null
    when coalesce(sum(weight), 0) <= 0 then null
    else round(
      100.0 * coalesce(sum(weight) filter (where status = 'pass'), 0) / sum(weight)
    )::integer
  end
  from public.audit_checks
  where user_id = p_user_id;
$$;

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.audits enable row level security;
alter table public.audit_checks enable row level security;
alter table public.deliverables enable row level security;
alter table public.requests enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.assistant_usage enable row level security;
alter table public.stripe_events enable row level security;

alter table public.profiles force row level security;
alter table public.plans force row level security;
alter table public.audits force row level security;
alter table public.audit_checks force row level security;
alter table public.deliverables force row level security;
alter table public.requests force row level security;
alter table public.assistant_messages force row level security;
alter table public.assistant_usage force row level security;
alter table public.stripe_events force row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.plans from anon, authenticated;
revoke all on table public.audits from anon, authenticated;
revoke all on table public.audit_checks from anon, authenticated;
revoke all on table public.deliverables from anon, authenticated;
revoke all on table public.requests from anon, authenticated;
revoke all on table public.assistant_messages from anon, authenticated;
revoke all on table public.assistant_usage from anon, authenticated;
revoke all on table public.stripe_events from anon, authenticated;

grant select (id, email, business_name, created_at, updated_at) on public.profiles to authenticated;
grant update (business_name) on public.profiles to authenticated;

grant select on public.plans to authenticated;
grant insert on public.plans to authenticated;

grant select on public.audits to authenticated;
grant select on public.audit_checks to authenticated;
grant select on public.deliverables to authenticated;
grant select, insert on public.requests to authenticated;
grant select on public.assistant_messages to authenticated;
grant select on public.assistant_usage to authenticated;

revoke all on function public.visibility_score(uuid) from public, anon;
grant execute on function public.visibility_score(uuid) to authenticated, service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy plans_select_own on public.plans
  for select to authenticated
  using (user_id = auth.uid());

create policy plans_insert_free_audit on public.plans
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and tier = 'audit'
    and status = 'active'
    and stripe_customer_id is null
    and stripe_subscription_id is null
    and stripe_checkout_session_id is null
    and stripe_price_id is null
    and current_period_end is null
  );

create policy audits_select_own on public.audits
  for select to authenticated
  using (user_id = auth.uid());

create policy audit_checks_select_own on public.audit_checks
  for select to authenticated
  using (user_id = auth.uid());

create policy deliverables_select_own on public.deliverables
  for select to authenticated
  using (user_id = auth.uid());

create policy requests_select_own on public.requests
  for select to authenticated
  using (user_id = auth.uid());

create policy requests_insert_own on public.requests
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and author_role = 'client'
    and status = 'open'
  );

create policy assistant_messages_select_own on public.assistant_messages
  for select to authenticated
  using (user_id = auth.uid());

create policy assistant_usage_select_own on public.assistant_usage
  for select to authenticated
  using (user_id = auth.uid());

comment on table public.requests is
  'Client change requests (hours, promos, listing corrections). Staff review them in the SQL editor. There is no staff UI in phase 1.';
comment on table public.audit_checks is
  'Source rows for the visibility score. Leave status unknown until the check is done. The score stays pending while any row is unknown.';
