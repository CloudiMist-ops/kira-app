-- Receipt line items, AI processing jobs, Google Drive connection, product price history.

create type public.job_status as enum ('queued', 'uploading', 'extracting', 'needs_review', 'confirmed', 'failed', 'cancelled');
create type public.drive_status as enum ('connected', 'expired', 'revoked');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  brand text check (char_length(brand) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index products_name_key on public.products (user_id, lower(name), lower(coalesce(brand, '')));

-- "This text on a Watsons receipt means that product." Written when the user matches products by hand.
create table public.product_aliases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null,
  merchant_id uuid,
  alias text not null check (char_length(alias) between 1 and 200),
  created_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products (id, user_id) on delete cascade,
  foreign key (merchant_id, user_id) references public.merchants (id, user_id) on delete cascade
);
create unique index product_aliases_key on public.product_aliases (user_id, lower(alias), merchant_id) nulls not distinct;
create index on public.product_aliases (product_id);
create index on public.product_aliases (merchant_id);

create table public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  product_id uuid,
  category_id uuid,
  position smallint not null default 0,
  original_name text not null check (char_length(original_name) between 1 and 200), -- exactly as printed
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) check (unit_price >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  final_price numeric(12,2) not null check (final_price >= 0), -- paid for the whole line
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade,
  foreign key (product_id, user_id) references public.products (id, user_id) on delete set null (product_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create index on public.transaction_items (transaction_id, position);
create index on public.transaction_items (product_id);
create index on public.transaction_items (category_id);

-- Only confirmed purchases. Written by the server when a receipt is confirmed (phase 3/4).
create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null,
  merchant_id uuid,
  transaction_item_id uuid not null unique,
  purchased_on date not null,
  list_unit_price numeric(12,2) check (list_unit_price >= 0),
  paid_unit_price numeric(12,2) not null check (paid_unit_price >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  voucher numeric(12,2) not null default 0 check (voucher >= 0),
  created_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products (id, user_id) on delete cascade,
  foreign key (merchant_id, user_id) references public.merchants (id, user_id) on delete set null (merchant_id),
  foreign key (transaction_item_id, user_id) references public.transaction_items (id, user_id) on delete cascade
);
create index on public.price_history (product_id, purchased_on desc);
create index on public.price_history (merchant_id);

-- What the AI read is kept apart from the receipt itself and from what the user confirmed.
create table public.receipt_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  receipt_id uuid not null,
  status public.job_status not null default 'queued',
  attempts smallint not null default 0,
  model text,
  extracted jsonb,
  warnings jsonb not null default '[]',
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (receipt_id, user_id) references public.receipts (id, user_id) on delete cascade
);
create index on public.receipt_processing_jobs (receipt_id);
create index on public.receipt_processing_jobs (user_id, status);

create table public.google_drive_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  google_email text not null,
  root_folder_id text,
  status public.drive_status not null default 'connected',
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Encrypted by the Edge Function before it gets here, and outside the API's reach.
create table private.google_drive_tokens (
  user_id uuid primary key references public.google_drive_connections (user_id) on delete cascade,
  refresh_token_ciphertext bytea not null,
  key_version smallint not null default 1,
  updated_at timestamptz not null default now()
);
alter table private.google_drive_tokens enable row level security;
revoke all on private.google_drive_tokens from public, anon, authenticated;
grant select, insert, update, delete on private.google_drive_tokens to service_role;

do $$
declare t text;
begin
  foreach t in array array['products','transaction_items','receipt_processing_jobs','google_drive_connections'] loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;
