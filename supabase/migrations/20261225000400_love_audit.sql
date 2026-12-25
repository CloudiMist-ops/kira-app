-- Daily Love and the audit log.

create type public.checkin_source as enum ('app', 'widget');

create table public.love_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  checkin_date date not null,
  source public.checkin_source not null default 'app',
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date) -- one heart per day, guaranteed by the database
);

create table public.love_streaks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  total_hearts int not null default 0,
  last_checkin date,
  updated_at timestamptz not null default now()
);

create table public.love_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, reward_key)
);

create table public.love_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  visibility public.visibility not null default 'private',
  memory_date date not null default current_date,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.love_memories (user_id, memory_date desc);
create trigger touch before update on public.love_memories for each row execute function private.touch_updated_at();

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  changes jsonb not null default '{}', -- {"amount": [old, new]}
  created_at timestamptz not null default now()
);
create index on public.audit_logs (user_id, created_at desc);
create index on public.audit_logs (entity_id);

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  diff jsonb;
begin
  -- While an account is being deleted its owner is already gone; there is nobody left to log for.
  if not exists (select 1 from auth.users where id = (r ->> 'user_id')::uuid) then return null; end if;
  select coalesce(jsonb_object_agg(k, jsonb_build_array(o -> k, n -> k)), '{}') into diff
  from jsonb_object_keys(r) k
  where k not in ('id', 'user_id', 'created_at', 'updated_at') and (o -> k) is distinct from (n -> k);
  if tg_op = 'UPDATE' and diff = '{}' then return null; end if;
  insert into public.audit_logs (user_id, action, entity, entity_id, changes)
  values ((r ->> 'user_id')::uuid, lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'user_id')::uuid, diff);
  return null;
end $$;

create trigger audit after insert or update or delete on public.transactions for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.budgets for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.budget_categories for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.savings_contributions for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.household_members for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.google_drive_connections for each row execute function private.audit_row();
