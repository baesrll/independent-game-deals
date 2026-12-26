create extension if not exists pgcrypto;

create type public.platform_type as enum ('PC', 'XBOX');
create type public.offer_status as enum ('active', 'expired', 'inactive', 'pending');
create type public.coupon_status as enum ('pending', 'verified', 'failed', 'expired', 'unknown');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  email_notifications boolean not null default true,
  website_notifications boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'user')) default 'user'
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null,
  platform public.platform_type not null,
  website_url text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique not null,
  description text,
  cover_image text,
  release_date date,
  steam_app_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  external_id text not null,
  regular_price numeric(10,2),
  sale_price numeric(10,2) not null check (sale_price >= 0),
  currency char(3) not null default 'USD',
  discount_percent numeric(5,2),
  product_url text not null,
  expires_at timestamptz,
  status public.offer_status not null default 'pending',
  last_verified_at timestamptz,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(store_id, external_id)
);

create table public.price_history (
  id bigint generated always as identity primary key,
  offer_id uuid not null references public.offers(id) on delete cascade,
  price numeric(10,2) not null check (price >= 0),
  currency char(3) not null default 'USD',
  recorded_at timestamptz not null default now()
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null,
  description text,
  discount_type text check (discount_type in ('percentage', 'fixed', 'other')),
  discount_value numeric(10,2),
  starts_at timestamptz,
  expires_at timestamptz,
  verification_status public.coupon_status not null default 'pending',
  verification_method text,
  source_url text,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique(store_id, code)
);

create table public.coupon_checks (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  status public.coupon_status not null,
  method text,
  response_summary text,
  checked_at timestamptz not null default now()
);

create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, game_id)
);

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  target_price numeric(10,2) not null check (target_price >= 0),
  currency char(3) not null default 'USD',
  enabled boolean not null default true,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text,
  read_at timestamptz,
  email_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  status text not null check (status in ('running','success','partial','failed')),
  records_processed integer not null default 0,
  records_failed integer not null default 0,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index offers_status_verified_idx on public.offers(status, last_verified_at desc);
create index offers_game_idx on public.offers(game_id);
create index offers_store_idx on public.offers(store_id);
create index price_history_offer_time_idx on public.price_history(offer_id, recorded_at desc);
create index coupons_status_expiry_idx on public.coupons(verification_status, expires_at);
create index alerts_enabled_idx on public.price_alerts(enabled) where enabled = true;
create index notifications_user_time_idx on public.notifications(user_id, created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.stores enable row level security;
alter table public.games enable row level security;
alter table public.offers enable row level security;
alter table public.price_history enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_checks enable row level security;
alter table public.wishlists enable row level security;
alter table public.price_alerts enable row level security;
alter table public.notifications enable row level security;
alter table public.ingestion_runs enable row level security;

create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "roles_read_own" on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy "stores_public_read" on public.stores for select to anon, authenticated using (enabled = true);
create policy "games_public_read" on public.games for select to anon, authenticated using (true);
create policy "offers_public_active_read" on public.offers for select to anon, authenticated using (status = 'active');
create policy "price_history_public_read" on public.price_history for select to anon, authenticated using (
  exists (select 1 from public.offers o where o.id = offer_id and o.status = 'active')
);
create policy "coupons_public_verified_read" on public.coupons for select to anon, authenticated using (
  verification_status = 'verified' and (expires_at is null or expires_at > now())
);
create policy "coupon_checks_admin_read" on public.coupon_checks for select to authenticated using (public.is_admin());
create policy "wishlists_read_own" on public.wishlists for select to authenticated using (user_id = auth.uid());
create policy "wishlists_insert_own" on public.wishlists for insert to authenticated with check (user_id = auth.uid());
create policy "wishlists_delete_own" on public.wishlists for delete to authenticated using (user_id = auth.uid());
create policy "alerts_read_own" on public.price_alerts for select to authenticated using (user_id = auth.uid());
create policy "alerts_insert_own" on public.price_alerts for insert to authenticated with check (user_id = auth.uid());
create policy "alerts_update_own" on public.price_alerts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "alerts_delete_own" on public.price_alerts for delete to authenticated using (user_id = auth.uid());
create policy "notifications_read_own" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ingestion_admin_read" on public.ingestion_runs for select to authenticated using (public.is_admin());

create policy "admin_manage_stores" on public.stores for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin_manage_games" on public.games for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin_manage_offers" on public.offers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin_manage_coupons" on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin_manage_coupon_checks" on public.coupon_checks for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.stores (name, code, platform, website_url) values
('Steam', 'steam', 'PC', 'https://store.steampowered.com'),
('Xbox Store', 'xbox', 'XBOX', 'https://www.xbox.com/en-US/games/store')
on conflict (code) do nothing;

-- Admins must be assigned manually by a trusted project owner after signup:
-- insert into public.user_roles(user_id, role) values ('AUTH_USER_UUID', 'admin');
