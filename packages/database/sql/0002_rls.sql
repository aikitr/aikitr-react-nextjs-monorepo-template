-- =============================================================================
-- 0002_rls.sql — Row Level Security (Supabase edition)
--
-- The self-hosted Spring edition enforces the same rules in the service layer.
-- Keeping both in sync is why every rule below is written in terms of the same
-- concept the application uses: "is the caller a member of this tenant?".
--
-- Skip this file when deploying behind Spring Cloud with a trusted DB user.
-- =============================================================================

alter table public.profiles        enable row level security;
alter table public.tenants         enable row level security;
alter table public.tenant_members  enable row level security;
alter table public.notifications   enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.subscriptions   enable row level security;

-- Helper: tenants the current user belongs to.
create or replace function public.current_user_tenant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select tenant_id from public.tenant_members where user_id = auth.uid();
$$;

-- Helper: is the current user an admin/owner of a given tenant?
create or replace function public.is_tenant_admin(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenant_members
    where user_id = auth.uid()
      and tenant_id = target_tenant
      and role in ('owner', 'admin')
  );
$$;

-- --------------------------------------------------------------------------
-- profiles
-- --------------------------------------------------------------------------
drop policy if exists "profiles: read own or same tenant" on public.profiles;
create policy "profiles: read own or same tenant"
  on public.profiles for select
  using (
    id = auth.uid()
    or current_tenant_id in (select public.current_user_tenant_ids())
  );

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- --------------------------------------------------------------------------
-- tenants
-- --------------------------------------------------------------------------
drop policy if exists "tenants: members can read" on public.tenants;
create policy "tenants: members can read"
  on public.tenants for select
  using (id in (select public.current_user_tenant_ids()));

drop policy if exists "tenants: admins can update" on public.tenants;
create policy "tenants: admins can update"
  on public.tenants for update
  using (public.is_tenant_admin(id));

-- --------------------------------------------------------------------------
-- tenant_members
-- --------------------------------------------------------------------------
drop policy if exists "members: read within tenant" on public.tenant_members;
create policy "members: read within tenant"
  on public.tenant_members for select
  using (tenant_id in (select public.current_user_tenant_ids()));

drop policy if exists "members: admins manage" on public.tenant_members;
create policy "members: admins manage"
  on public.tenant_members for all
  using (public.is_tenant_admin(tenant_id))
  with check (public.is_tenant_admin(tenant_id));

-- --------------------------------------------------------------------------
-- notifications — strictly personal
-- --------------------------------------------------------------------------
drop policy if exists "notifications: recipient only" on public.notifications;
create policy "notifications: recipient only"
  on public.notifications for select
  using (recipient_id = auth.uid());

drop policy if exists "notifications: recipient can mark read" on public.notifications;
create policy "notifications: recipient can mark read"
  on public.notifications for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- --------------------------------------------------------------------------
-- orders — tenant scoped
-- --------------------------------------------------------------------------
drop policy if exists "orders: tenant members read" on public.orders;
create policy "orders: tenant members read"
  on public.orders for select
  using (tenant_id in (select public.current_user_tenant_ids()));

drop policy if exists "orders: tenant admins write" on public.orders;
create policy "orders: tenant admins write"
  on public.orders for all
  using (public.is_tenant_admin(tenant_id))
  with check (public.is_tenant_admin(tenant_id));

drop policy if exists "order_items: follow parent order" on public.order_items;
create policy "order_items: follow parent order"
  on public.order_items for select
  using (
    order_id in (
      select id from public.orders
      where tenant_id in (select public.current_user_tenant_ids())
    )
  );

-- --------------------------------------------------------------------------
-- subscriptions — read-only for members, written by webhooks/service role
-- --------------------------------------------------------------------------
drop policy if exists "subscriptions: members read" on public.subscriptions;
create policy "subscriptions: members read"
  on public.subscriptions for select
  using (tenant_id in (select public.current_user_tenant_ids()));
