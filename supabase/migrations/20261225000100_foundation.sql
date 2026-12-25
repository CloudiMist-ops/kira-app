-- Foundation: private schema, people, households, sharing.
-- Rules used in every migration:
--   * every row has one owner (user_id); nobody else can write it
--   * a partner can READ a row only when its owner marked it 'shared'
--   * helper and trigger functions live in "private", which the API does not expose

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public;

create type public.visibility as enum ('private', 'shared');
create type public.household_role as enum ('owner', 'partner');

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  currency char(3) not null default 'MYR' check (currency = 'MYR'),
  time_zone text not null default 'Asia/Kuala_Lumpur',
  theme jsonb not null default '{}' check (jsonb_typeof(theme) = 'object' and pg_column_size(theme) < 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade, -- one household per person
  role public.household_role not null,
  created_at timestamptz not null default now(),
  unique (household_id, role) -- one owner + one partner = two people at most
);

create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  invited_by uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.household_invitations (household_id);
create index on public.household_invitations (invited_by);

-- The other person in my household, or null. Used by the RLS policies.
create function private.partner_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select other.user_id
  from public.household_members me
  join public.household_members other on other.household_id = me.household_id and other.user_id <> me.user_id
  where me.user_id = (select auth.uid())
$$;

create function private.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = (select auth.uid())
$$;

create function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create trigger touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger touch before update on public.households for each row execute function private.touch_updated_at();
