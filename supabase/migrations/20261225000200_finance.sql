-- Finance. Money is numeric(12,2), never floating point.
-- Composite foreign keys (x_id, user_id) make it impossible to link to another person's category, merchant, etc.

create type public.transaction_type as enum ('expense', 'income');
create type public.transaction_source as enum ('manual', 'receipt', 'import', 'recurring');
create type public.payment_kind as enum ('cash', 'debit_card', 'credit_card', 'ewallet', 'duitnow_qr', 'online_banking', 'other');
create type public.recurrence as enum ('weekly', 'monthly', 'yearly');
create type public.merchant_channel as enum ('physical', 'online', 'unknown');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  emoji text not null default '🍓' check (char_length(emoji) <= 16),
  color text not null default '#E85D75' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  description text check (char_length(description) <= 200),
  sort_order int not null default 100,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_name_key on public.categories (user_id, lower(name));

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind public.payment_kind not null default 'other',
  sort_order int not null default 100,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index payment_methods_name_key on public.payment_methods (user_id, lower(name));

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  channel public.merchant_channel not null default 'unknown',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index merchants_name_key on public.merchants (user_id, lower(name));

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type public.transaction_type not null default 'expense',
  amount numeric(12,2) not null check (amount > 0),
  category_id uuid,
  payment_method_id uuid,
  frequency public.recurrence not null default 'monthly',
  next_due date not null,
  ends_on date,
  is_payday boolean not null default false,
  remind_days_before smallint not null default 1 check (remind_days_before between 0 and 30),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (payment_method_id, user_id) references public.payment_methods (id, user_id) on delete set null (payment_method_id)
);
create index on public.recurring_transactions (user_id, next_due) where active;

-- Receipt metadata only. The picture lives in the connected Google Drive.
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  drive_file_id text,
  original_filename text not null check (char_length(original_filename) <= 255),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  file_size int not null check (file_size between 1 and 15728640),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, sha256) -- the same file cannot be uploaded twice
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(), -- the app may send its own id, so a retry cannot create a duplicate
  user_id uuid not null references auth.users (id) on delete cascade,
  visibility public.visibility not null default 'private',
  type public.transaction_type not null,
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null default 'MYR' check (currency = 'MYR'),
  occurred_on date not null check (occurred_on between '2000-01-01' and '2100-12-31'),
  occurred_time time,
  category_id uuid,
  merchant_id uuid,
  payment_method_id uuid,
  receipt_id uuid,
  recurring_id uuid,
  source public.transaction_source not null default 'manual',
  note text check (char_length(note) <= 500),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (merchant_id, user_id) references public.merchants (id, user_id) on delete set null (merchant_id),
  foreign key (payment_method_id, user_id) references public.payment_methods (id, user_id) on delete set null (payment_method_id),
  foreign key (receipt_id, user_id) references public.receipts (id, user_id) on delete set null (receipt_id),
  foreign key (recurring_id, user_id) references public.recurring_transactions (id, user_id) on delete set null (recurring_id)
);
create index transactions_history on public.transactions (user_id, occurred_on desc, created_at desc, id desc) where deleted_at is null;
create index on public.transactions (category_id);
create index on public.transactions (merchant_id);
create index on public.transactions (payment_method_id);
create index on public.transactions (receipt_id);
create index on public.transactions (recurring_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  visibility public.visibility not null default 'private',
  month date not null check (extract(day from month) = 1),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  alert_levels smallint[] not null default '{50,75,90,100}' check (cardinality(alert_levels) <= 8 and 0 < all (alert_levels) and 200 >= all (alert_levels)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, month)
);

create table public.budget_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  budget_id uuid not null,
  category_id uuid not null,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (budget_id, category_id),
  foreign key (budget_id, user_id) references public.budgets (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);
create index on public.budget_categories (category_id);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null default '🫙' check (char_length(emoji) <= 16),
  target_amount numeric(12,2) not null check (target_amount > 0),
  monthly_contribution numeric(12,2) check (monthly_contribution >= 0),
  target_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.savings_goals (user_id);

-- The current amount of a goal is always the sum of its contributions; it is never stored twice.
create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  amount numeric(12,2) not null check (amount <> 0), -- negative = money taken out
  contributed_on date not null,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);
create index on public.savings_contributions (goal_id, contributed_on);

create table public.saved_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  origin text not null check (char_length(origin) <= 200),
  destination text not null check (char_length(destination) <= 200),
  distance_km numeric(8,2) not null check (distance_km > 0),
  litres_per_100km numeric(5,2) not null check (litres_per_100km > 0),
  petrol_price numeric(6,3) not null check (petrol_price > 0),
  toll_amount numeric(12,2) not null default 0 check (toll_amount >= 0),
  round_trip boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.saved_routes (user_id);

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  budget_alerts boolean not null default true,
  bill_reminders boolean not null default true,
  love_reminder boolean not null default true,
  love_reminder_time time not null default '20:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['categories','payment_methods','merchants','recurring_transactions','receipts','transactions','budgets','budget_categories','savings_goals','saved_routes','notification_preferences'] loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;
