-- Google Drive receipt storage. The refresh token is encrypted by the Edge Function; only that function (service_role) can read it back.
create table private.google_drive_states (
  state uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table private.google_drive_states enable row level security;
revoke all on private.google_drive_states from public, anon, authenticated;

alter table public.google_drive_connections add column calendar boolean not null default false, add column calendar_id text;

create function public.drive_me() returns uuid language sql stable security definer set search_path = '' as $$ select private.require_user() $$;

create function public.drive_begin() returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_state uuid;
begin
  delete from private.google_drive_states where user_id = v_user or expires_at < now();
  insert into private.google_drive_states (user_id) values (v_user) returning state into v_state;
  return v_state;
end $$;

-- Only the person who started the connection can finish it, once.
create function public.drive_claim(p_state uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  delete from private.google_drive_states where state = p_state and user_id = v_user and expires_at > now();
  if not found then raise exception 'This connection attempt has expired' using errcode = '22023'; end if;
  return v_user;
end $$;

create function public.drive_save(p_user uuid, p_email text, p_cipher text, p_calendar boolean default false) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.google_drive_connections (user_id, google_email, calendar) values (p_user, left(p_email, 320), p_calendar)
  on conflict (user_id) do update set google_email = excluded.google_email, calendar = excluded.calendar,
    calendar_id = case when public.google_drive_connections.google_email = excluded.google_email then public.google_drive_connections.calendar_id end, status = 'connected', root_folder_id = null, last_checked_at = now();
  insert into private.google_drive_tokens (user_id, refresh_token_ciphertext) values (p_user, decode(p_cipher, 'base64'))
  on conflict (user_id) do update set refresh_token_ciphertext = excluded.refresh_token_ciphertext, updated_at = now();
end $$;
create function public.drive_calendar(p_user uuid, p_calendar text) returns void language sql security definer set search_path = '' as $$
  update public.google_drive_connections set calendar_id = left(p_calendar, 500) where user_id = p_user
$$;
create function public.drive_token(p_user uuid) returns text language sql stable security definer set search_path = '' as $$
  select replace(encode(refresh_token_ciphertext, 'base64'), E'\n', '') from private.google_drive_tokens where user_id = p_user
$$;
create function public.drive_mark(p_user uuid, p_status public.drive_status) returns void language sql security definer set search_path = '' as $$
  update public.google_drive_connections set status = p_status, last_checked_at = now() where user_id = p_user
$$;
create function public.drive_forget(p_user uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.google_drive_connections where user_id = p_user
$$;

create function public.drive_store(p_user uuid, p_receipt uuid, p_file text, p_mime text, p_size int) returns void language sql security definer set search_path = '' as $$
  update public.receipts set drive_file_id = p_file, mime_type = p_mime, file_size = p_size, uploaded_at = now() where id = p_receipt and user_id = p_user
$$;

-- A daily ceiling, so a stuck screen cannot use up the Gemini quota.
create table private.ai_uses (user_id uuid not null references auth.users (id) on delete cascade, day date not null, uses int not null, primary key (user_id, day));
alter table private.ai_uses enable row level security;
revoke all on private.ai_uses from public, anon, authenticated;
create function public.ai_use() returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_uses int;
begin
  insert into private.ai_uses as a values (v_user, private.my_today(), 1) on conflict (user_id, day) do update set uses = a.uses + 1 returning a.uses into v_uses;
  if v_uses > 20 then raise exception 'You have asked 20 times today. Try again tomorrow.' using errcode = '22023'; end if;
end $$;
revoke execute on function public.ai_use() from public, anon;
grant execute on function public.ai_use() to authenticated;
revoke execute on function public.drive_store(uuid, uuid, text, text, int) from public, anon, authenticated;
grant execute on function public.drive_store(uuid, uuid, text, text, int) to service_role;

-- Attaching an original to a record that has no receipt yet.
create function public.receipt_for(p_transaction uuid, p_sha256 text, p_mime text, p_size int, p_filename text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_receipt uuid;
begin
  select receipt_id into v_receipt from public.transactions where id = p_transaction and user_id = v_user and deleted_at is null for update;
  if not found then raise exception 'Not found' using errcode = '22023'; end if;
  if v_receipt is null then
    insert into public.receipts (user_id, sha256, mime_type, file_size, original_filename) values (v_user, p_sha256, p_mime, p_size, left(coalesce(nullif(p_filename, ''), 'receipt'), 255))
    on conflict (user_id, sha256) do update set original_filename = public.receipts.original_filename returning id into v_receipt;
    update public.transactions set receipt_id = v_receipt where id = p_transaction;
  end if;
  return v_receipt;
end $$;

revoke execute on function public.drive_me(), public.drive_begin(), public.drive_claim(uuid), public.receipt_for(uuid, text, text, int, text) from public, anon;
grant execute on function public.drive_me(), public.drive_begin(), public.drive_claim(uuid), public.receipt_for(uuid, text, text, int, text) to authenticated;
revoke execute on function public.drive_save(uuid, text, text, boolean), public.drive_calendar(uuid, text), public.drive_token(uuid), public.drive_mark(uuid, public.drive_status), public.drive_forget(uuid) from public, anon, authenticated;
grant execute on function public.drive_save(uuid, text, text, boolean), public.drive_calendar(uuid, text), public.drive_token(uuid), public.drive_mark(uuid, public.drive_status), public.drive_forget(uuid) to service_role;

-- History can also be narrowed by shop and by year.
drop function public.transaction_history(date, public.transaction_type, uuid, uuid, text, boolean, date, timestamptz, uuid, int);
create function public.transaction_history(
  p_month date default null, p_type public.transaction_type default null, p_category uuid default null, p_payment_method uuid default null,
  p_search text default null, p_partner boolean default false, p_before_date date default null, p_before_created timestamptz default null, p_before_id uuid default null, p_limit int default 30, p_merchant uuid default null, p_year int default null
) returns table (id uuid, type public.transaction_type, amount text, occurred_on date, note text, visibility public.visibility, source public.transaction_source,
  category_id uuid, category_name text, category_emoji text, category_color text, merchant_name text, payment_method_id uuid, payment_method_name text, mine boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select t.id, t.type, t.amount::text, t.occurred_on, t.note, t.visibility, t.source,
    c.id, c.name, c.emoji, c.color, m.name, p.id, p.name, t.user_id = (select auth.uid()), t.created_at
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  left join public.merchants m on m.id = t.merchant_id
  left join public.payment_methods p on p.id = t.payment_method_id
  where t.deleted_at is null
    and (t.user_id = (select auth.uid())) <> coalesce(p_partner, false)
    and (p_month is null or (t.occurred_on >= date_trunc('month', p_month)::date and t.occurred_on < (date_trunc('month', p_month) + interval '1 month')::date))
    and (p_type is null or t.type = p_type)
    and (p_merchant is null or t.merchant_id = p_merchant)
    and (p_year is null or (t.occurred_on >= make_date(p_year, 1, 1) and t.occurred_on < make_date(p_year + 1, 1, 1)))
    and (p_category is null or t.category_id = p_category)
    and (p_payment_method is null or t.payment_method_id = p_payment_method)
    and (coalesce(btrim(p_search), '') = ''
      or strpos(lower(coalesce(t.note, '') || ' ' || coalesce(m.name, '')), lower(btrim(p_search))) > 0
      or exists (select 1 from public.transaction_items i where i.transaction_id = t.id and strpos(lower(i.original_name), lower(btrim(p_search))) > 0))
    and (p_before_date is null or (t.occurred_on, t.created_at, t.id) < (p_before_date, p_before_created, p_before_id))
  order by t.occurred_on desc, t.created_at desc, t.id desc
  limit least(greatest(p_limit, 1), 100)
$$;
revoke execute on function public.transaction_history(date, public.transaction_type, uuid, uuid, text, boolean, date, timestamptz, uuid, int, uuid, int) from public, anon;
grant execute on function public.transaction_history(date, public.transaction_type, uuid, uuid, text, boolean, date, timestamptz, uuid, int, uuid, int) to authenticated;
