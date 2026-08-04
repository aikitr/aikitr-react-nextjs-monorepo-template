-- =============================================================================
-- 0001_init.sql — core schema
--
-- Written for PostgreSQL 15+. It runs unchanged on Supabase and on a
-- self-managed Postgres behind Spring Cloud, which is precisely the point:
-- the same physical model backs both editions.
-- =============================================================================

create extension if not exists "pgcrypto";

-- --------------------------------------------------------------------------
-- tenants
-- --------------------------------------------------------------------------
create table if not exists public.tenants (
  id             uuid primary key default gen_random_uuid(),
  name           text        not null,
  slug           text        not null unique,
  logo_url       text,
  plan           text        not null default 'free'
                 check (plan in ('free', 'pro', 'business', 'enterprise')),
  status         text        not null default 'trialing'
                 check (status in ('active', 'trialing', 'past_due', 'suspended')),
  owner_id       uuid        not null,
  seats_used     integer     not null default 0,
  seats_limit    integer,
  trial_ends_at  timestamptz,
  settings       jsonb       not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- profiles — application-level user data.
-- On Supabase, id references auth.users(id); self-hosted deployments point it
-- at their own identity table instead.
-- --------------------------------------------------------------------------
create table if not exists public.profiles (
  id                uuid primary key,
  email             citext      not null unique,
  email_verified    boolean     not null default false,
  display_name      text,
  avatar_url        text,
  phone             text,
  status            text        not null default 'active'
                    check (status in ('active', 'invited', 'suspended', 'deleted')),
  current_tenant_id uuid references public.tenants (id) on delete set null,
  last_sign_in_at   timestamptz,
  locale            text        default 'zh-CN',
  bio               text,
  job_title         text,
  company           text,
  timezone          text,
  metadata          jsonb       not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists profiles_current_tenant_idx on public.profiles (current_tenant_id);
create index if not exists profiles_status_idx on public.profiles (status);

alter table public.tenants
  add constraint tenants_owner_fk foreign key (owner_id) references public.profiles (id) on delete restrict;

-- --------------------------------------------------------------------------
-- tenant_members — the multi-tenancy join table
-- --------------------------------------------------------------------------
create table if not exists public.tenant_members (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid        not null references public.tenants (id) on delete cascade,
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  role       text        not null default 'member'
             check (role in ('owner', 'admin', 'member', 'viewer')),
  invited_by uuid references public.profiles (id) on delete set null,
  joined_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create index if not exists tenant_members_user_idx on public.tenant_members (user_id);

-- --------------------------------------------------------------------------
-- notifications
-- --------------------------------------------------------------------------
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid        not null references public.profiles (id) on delete cascade,
  tenant_id    uuid references public.tenants (id) on delete cascade,
  channel      text        not null default 'in_app'
               check (channel in ('in_app', 'email', 'sms', 'webhook', 'wechat')),
  level        text        not null default 'info'
               check (level in ('info', 'success', 'warning', 'error')),
  title        text        not null,
  body         text,
  action_url   text,
  read_at      timestamptz,
  payload      jsonb       not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Partial index: the unread badge query is the hottest read in the product.
create index if not exists notifications_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

-- --------------------------------------------------------------------------
-- orders
-- --------------------------------------------------------------------------
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid        not null references public.tenants (id) on delete cascade,
  order_no       text        not null unique,
  customer_id    uuid        not null references public.profiles (id) on delete restrict,
  customer_name  text,
  status         text        not null default 'draft'
                 check (status in ('draft', 'pending_payment', 'paid', 'fulfilled', 'cancelled', 'refunded')),
  -- Money is stored in minor units as bigint. Never float, never numeric-as-money.
  subtotal_minor bigint      not null default 0,
  discount_minor bigint      not null default 0,
  tax_minor      bigint      not null default 0,
  total_minor    bigint      not null default 0,
  currency       text        not null default 'CNY',
  paid_at        timestamptz,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists orders_tenant_created_idx on public.orders (tenant_id, created_at desc);
create index if not exists orders_status_idx on public.orders (tenant_id, status);

create table if not exists public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid    not null references public.orders (id) on delete cascade,
  product_id       uuid    not null,
  name             text    not null,
  quantity         integer not null check (quantity > 0),
  unit_price_minor bigint  not null,
  currency         text    not null default 'CNY'
);

create index if not exists order_items_order_idx on public.order_items (order_id);

-- --------------------------------------------------------------------------
-- subscriptions
-- --------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid        not null unique references public.tenants (id) on delete cascade,
  plan_id              text        not null,
  status               text        not null default 'trialing'
                       check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete')),
  current_period_start timestamptz not null default now(),
  current_period_end   timestamptz not null,
  cancel_at_period_end boolean     not null default false,
  trial_ends_at        timestamptz,
  quantity             integer     not null default 1,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- updated_at maintenance
-- --------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  target text;
begin
  foreach target in array array[
    'tenants', 'profiles', 'tenant_members', 'notifications', 'orders', 'subscriptions'
  ]
  loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I;
       create trigger set_updated_at before update on public.%I
       for each row execute function public.set_updated_at();',
      target, target
    );
  end loop;
end;
$$;
