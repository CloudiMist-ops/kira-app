-- Functions the app may call.

-- New account: profile, default categories and payment methods.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', ''), 60));
  insert into public.notification_preferences (user_id) values (new.id);
  insert into public.love_streaks (user_id) values (new.id);
  insert into public.categories (user_id, name, emoji, color, sort_order) values
    (new.id, 'Makanan & Minuman', '🍜', '#C2415A', 10),
    (new.id, 'Make Up & Skincare', '💄', '#A14E9B', 20),
    (new.id, 'Shopping', '🛍️', '#6F5BB5', 30),
    (new.id, 'Toll', '🛣️', '#3F77B0', 40),
    (new.id, 'Petrol', '⛽', '#2E8584', 50),
    (new.id, 'Bil & Utiliti', '💡', '#9A6B12', 60),
    (new.id, 'Hiburan', '🎬', '#B8562B', 70),
    (new.id, 'Kesihatan', '🩺', '#3E8455', 80),
    (new.id, 'Travel', '✈️', '#4A6FA5', 90),
    (new.id, 'Others', '🍓', '#9B7770', 100);
  insert into public.payment_methods (user_id, name, kind, sort_order) values
    (new.id, 'Cash', 'cash', 10),
    (new.id, 'Debit Card', 'debit_card', 20),
    (new.id, 'Credit Card', 'credit_card', 30),
    (new.id, 'Touch ''n Go eWallet', 'ewallet', 40),
    (new.id, 'DuitNow QR', 'duitnow_qr', 50),
    (new.id, 'Online Banking', 'online_banking', 60),
    (new.id, 'Other', 'other', 70);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- Finds or creates the caller's merchant, ignoring upper/lower case.
create function public.ensure_merchant(p_name text) returns uuid
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_id uuid; v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if v_name = '' then return null; end if;
  insert into public.merchants (user_id, name) values (v_user, v_name) on conflict (user_id, lower(name)) do nothing;
  select id into v_id from public.merchants where user_id = v_user and lower(name) = lower(v_name);
  return v_id;
end $$;

-- Dashboard figures for one month: the caller's own records only.
create function public.month_summary(p_month date) returns jsonb
language sql stable set search_path = '' as $$
  with tx as (
    select type, amount, category_id from public.transactions
    where user_id = (select auth.uid()) and deleted_at is null
      and occurred_on >= date_trunc('month', p_month)::date
      and occurred_on < (date_trunc('month', p_month) + interval '1 month')::date
  )
  select jsonb_build_object(
    'income', (select coalesce(sum(amount), 0)::text from tx where type = 'income'),
    'expense', (select coalesce(sum(amount), 0)::text from tx where type = 'expense'),
    'budget', (select total_amount::text from public.budgets where user_id = (select auth.uid()) and month = date_trunc('month', p_month)::date),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category_id', category_id, 'spent', s::text) order by s desc), '[]')
                   from (select category_id, sum(amount) s from tx where type = 'expense' group by category_id) c)
  )
$$;

-- History page: newest first, with names filled in. Pass the last row's date, created_at and id to get the next page.
-- Runs with the caller's rights, so RLS still decides which rows exist.
create function public.transaction_history(
  p_month date default null, p_type public.transaction_type default null, p_category uuid default null, p_payment_method uuid default null,
  p_search text default null, p_partner boolean default false, p_before_date date default null, p_before_created timestamptz default null, p_before_id uuid default null, p_limit int default 30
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
    and (p_category is null or t.category_id = p_category)
    and (p_payment_method is null or t.payment_method_id = p_payment_method)
    and (coalesce(btrim(p_search), '') = ''
      or strpos(lower(coalesce(t.note, '') || ' ' || coalesce(m.name, '')), lower(btrim(p_search))) > 0
      or exists (select 1 from public.transaction_items i where i.transaction_id = t.id and strpos(lower(i.original_name), lower(btrim(p_search))) > 0))
    and (p_before_date is null or (t.occurred_on, t.created_at, t.id) < (p_before_date, p_before_created, p_before_id))
  order by t.occurred_on desc, t.created_at desc, t.id desc
  limit least(greatest(p_limit, 1), 100)
$$;

-- Saves a month's budget in one step, so the total and the category limits can never disagree half-way.
create function public.save_budget(p_month date, p_total numeric, p_categories jsonb default '[]') returns uuid
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_id uuid;
begin
  insert into public.budgets (user_id, month, total_amount) values (v_user, date_trunc('month', p_month)::date, p_total)
  on conflict (user_id, month) do update set total_amount = excluded.total_amount
  returning id into v_id;
  delete from public.budget_categories b where b.budget_id = v_id
    and b.category_id not in (select (c ->> 'category_id')::uuid from jsonb_array_elements(p_categories) c);
  insert into public.budget_categories (user_id, budget_id, category_id, amount)
  select v_user, v_id, (c ->> 'category_id')::uuid, (c ->> 'amount')::numeric from jsonb_array_elements(p_categories) c
  on conflict (budget_id, category_id) do update set amount = excluded.amount where public.budget_categories.amount <> excluded.amount;
  return v_id;
end $$;

-- One heart per day. p_date lets a widget tap made offline arrive up to 7 days late.
create function public.love_checkin(p_date date default null, p_source public.checkin_source default 'app') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_today date; v_date date; v_new boolean; s public.love_streaks;
begin
  select (now() at time zone coalesce((select name from pg_catalog.pg_timezone_names where name = p.time_zone), 'Asia/Kuala_Lumpur'))::date
    into v_today from public.profiles p where p.id = v_user;
  v_date := coalesce(p_date, v_today);
  if v_date > v_today or v_date < v_today - 7 then raise exception 'That day can no longer be saved' using errcode = '22023'; end if;

  perform 1 from public.love_streaks where user_id = v_user for update; -- app and widget tapping together wait in line
  insert into public.love_checkins (user_id, checkin_date, source) values (v_user, v_date, p_source) on conflict do nothing;
  v_new := found;

  if v_new then
    with runs as (
      select checkin_date, checkin_date - (row_number() over (order by checkin_date))::int as grp
      from public.love_checkins where user_id = v_user
    ), lengths as (select max(checkin_date) as last, count(*)::int as len from runs group by grp)
    update public.love_streaks set
      current_streak = (select len from lengths order by last desc limit 1),
      longest_streak = (select max(len) from lengths),
      total_hearts = (select sum(len) from lengths),
      last_checkin = (select max(last) from lengths),
      updated_at = now()
    where user_id = v_user;
  end if;
  select * into s from public.love_streaks where user_id = v_user;

  insert into public.love_rewards (user_id, reward_key)
  select v_user, r.key from (values ('first_heart', 1, 0), ('berry_heart', 0, 7), ('blossom_heart', 0, 14), ('golden_heart', 0, 30), ('garden_30', 30, 0), ('garden_100', 100, 0)) r (key, total, streak)
  where s.total_hearts >= r.total and s.longest_streak >= r.streak
  on conflict do nothing;

  return jsonb_build_object('new', v_new, 'date', v_date, 'today', v_today, 'current_streak', s.current_streak,
    'longest_streak', s.longest_streak, 'total_hearts', s.total_hearts, 'last_checkin', s.last_checkin);
end $$;

-- Household: create + invite, join, leave.
create function public.invite_partner(p_household_name text default 'Our Little World') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_home uuid := private.my_household_id(); v_code text; v_expires timestamptz := now() + interval '48 hours';
begin
  if v_home is null then
    insert into public.households (name, created_by) values (left(coalesce(nullif(btrim(p_household_name), ''), 'Our Little World'), 60), v_user) returning id into v_home;
    insert into public.household_members (household_id, user_id, role) values (v_home, v_user, 'owner');
  end if;
  if private.partner_id() is not null then raise exception 'You are already connected to a partner' using errcode = '22023'; end if;
  delete from public.household_invitations where household_id = v_home and accepted_at is null; -- only the newest code works
  v_code := upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
  insert into public.household_invitations (household_id, invited_by, code_hash, expires_at)
  values (v_home, v_user, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_expires);
  return jsonb_build_object('code', v_code, 'expires_at', v_expires);
end $$;

create function public.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); inv public.household_invitations; v_free public.household_role; v_old uuid;
begin
  select * into inv from public.household_invitations
  where code_hash = encode(sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'UTF8')), 'hex')
    and accepted_at is null and expires_at > now() for update;
  if inv.id is null then raise exception 'This code is wrong or has expired' using errcode = '22023'; end if;
  v_old := private.my_household_id();
  if v_old = inv.household_id then raise exception 'You cannot use your own code' using errcode = '22023'; end if;
  if private.partner_id() is not null then raise exception 'You are already connected to a partner' using errcode = '22023'; end if;
  if v_old is not null then delete from public.households where id = v_old; end if; -- an empty household from an unused invite
  select r into v_free from unnest(array['partner', 'owner']::public.household_role[]) r
  where not exists (select 1 from public.household_members m where m.household_id = inv.household_id and m.role = r) limit 1;
  if v_free is null then raise exception 'This household already has two people' using errcode = '22023'; end if;
  insert into public.household_members (household_id, user_id, role) values (inv.household_id, v_user, v_free);
  update public.household_invitations set accepted_at = now() where id = inv.id;
  return inv.household_id;
end $$;

create function public.leave_household() returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_home uuid := private.my_household_id();
begin
  delete from public.household_members where user_id = v_user;
  delete from public.households h where h.id = v_home and not exists (select 1 from public.household_members m where m.household_id = h.id);
end $$;

-- When a household breaks up, everything goes back to private on both sides.
-- Otherwise a later partner would see what was shared with an earlier one.
create function private.unshare_on_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_users uuid[];
begin
  select array_agg(user_id) || old.user_id into v_users from public.household_members where household_id = old.household_id;
  v_users := coalesce(v_users, array[old.user_id]);
  update public.transactions set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.budgets set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.savings_goals set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.love_memories set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  return null;
end $$;
create trigger unshare after delete on public.household_members for each row execute function private.unshare_on_leave();

-- Everything the caller owns, as one JSON document.
create function public.export_my_data() returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_user uuid := private.require_user(); t text; v_rows jsonb; v_out jsonb := jsonb_build_object('exported_at', now(), 'format', 1);
begin
  select to_jsonb(p) into v_rows from public.profiles p where id = v_user;
  v_out := v_out || jsonb_build_object('profile', v_rows);
  foreach t in array array['categories','payment_methods','merchants','recurring_transactions','transactions','transaction_items','receipts','products','product_aliases','price_history','budgets','budget_categories','savings_goals','savings_contributions','saved_routes','notification_preferences','love_checkins','love_streaks','love_rewards','love_memories','audit_logs'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1', t) into v_rows using v_user;
    v_out := v_out || jsonb_build_object(t, v_rows);
  end loop;
  return v_out;
end $$;

-- Permanent. Every table cascades from auth.users.
create function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if p_confirm is distinct from 'DELETE' then raise exception 'Type DELETE to confirm' using errcode = '22023'; end if;
  perform public.leave_household();
  delete from auth.users where id = v_user;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.ensure_merchant(text), public.month_summary(date),
  public.transaction_history(date, public.transaction_type, uuid, uuid, text, boolean, date, timestamptz, uuid, int), public.save_budget(date, numeric, jsonb),
  public.love_checkin(date, public.checkin_source), public.invite_partner(text), public.accept_invite(text), public.leave_household(),
  public.export_my_data(), public.delete_my_account(text) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.partner_id(), private.my_household_id(), private.require_user() to authenticated;
