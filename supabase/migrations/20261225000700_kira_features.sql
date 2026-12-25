-- Features brought over from Kira: receipt items and prices, recurring payments, analysis, scanning, import.

-- Prices are read from the purchased items themselves, so an edited or deleted record can never leave an old price behind.
drop table public.price_history;

alter table public.recurring_transactions add column anchor_day smallint check (anchor_day between 1 and 31);
alter table public.recurring_transactions add constraint monthly_needs_anchor check (frequency <> 'monthly' or anchor_day is not null);

create function private.my_today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select z.name from public.profiles p join pg_catalog.pg_timezone_names z on z.name = p.time_zone where p.id = (select auth.uid())), 'Asia/Kuala_Lumpur'))::date
$$;

-- Saves a record together with its items, or not at all. p_items null leaves the items as they are.
create function public.save_transaction(p_id uuid, p_data jsonb, p_items jsonb default null) returns void
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_item jsonb; v_name text; v_product uuid; v_pos int := 0; v_merchant uuid;
begin
  v_merchant := public.ensure_merchant(p_data ->> 'merchant');
  insert into public.transactions (id, user_id, type, amount, occurred_on, note, merchant_id, category_id, payment_method_id, visibility, source, receipt_id)
  values (p_id, v_user, (p_data ->> 'type')::public.transaction_type, (p_data ->> 'amount')::numeric, (p_data ->> 'occurred_on')::date, nullif(p_data ->> 'note', ''), v_merchant,
    (p_data ->> 'category_id')::uuid, (p_data ->> 'payment_method_id')::uuid, coalesce(p_data ->> 'visibility', 'private')::public.visibility,
    case when p_data ->> 'receipt_id' is null then 'manual' else 'receipt' end::public.transaction_source, (p_data ->> 'receipt_id')::uuid)
  on conflict (id) do update set type = excluded.type, amount = excluded.amount, occurred_on = excluded.occurred_on, note = excluded.note, merchant_id = excluded.merchant_id,
    category_id = excluded.category_id, payment_method_id = excluded.payment_method_id, visibility = excluded.visibility;
  if p_items is null then return; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'A record can hold 100 items at most' using errcode = '22023'; end if;

  delete from public.transaction_items where transaction_id = p_id and user_id = v_user;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_name := btrim(regexp_replace(v_item ->> 'name', '\s+', ' ', 'g'));
    select product_id into v_product from public.product_aliases where user_id = v_user and lower(alias) = lower(v_name) limit 1;
    if v_product is null then
      insert into public.products (user_id, name) values (v_user, left(v_name, 160)) on conflict (user_id, lower(name), lower(coalesce(brand, ''))) do nothing;
      select id into v_product from public.products where user_id = v_user and lower(name) = lower(left(v_name, 160)) and brand is null;
    end if;
    insert into public.transaction_items (user_id, transaction_id, product_id, position, original_name, quantity, final_price)
    values (v_user, p_id, v_product, v_pos, v_name, coalesce((v_item ->> 'quantity')::numeric, 1), (v_item ->> 'price')::numeric);
    v_pos := v_pos + 1;
  end loop;
end $$;

-- What I paid per piece. Own, undeleted purchases only.
create view private.my_prices with (security_invoker = true) as
  select i.product_id, t.occurred_on, t.created_at, round(i.final_price / i.quantity, 2) as unit_price, m.name as merchant
  from public.transaction_items i
  join public.transactions t on t.id = i.transaction_id
  left join public.merchants m on m.id = t.merchant_id
  where i.user_id = (select auth.uid()) and t.deleted_at is null and i.product_id is not null;
revoke all on private.my_prices from public, anon;
grant select on private.my_prices to authenticated;

create function public.price_list(p_search text default null) returns table (product_id uuid, name text, times int, average text, lowest text, lowest_on date, lowest_at text, latest text, latest_on date, latest_at text)
language sql stable set search_path = '' as $$
  select p.id, p.name, count(*)::int, round(avg(x.unit_price), 2)::text,
    (array_agg(x.unit_price order by x.unit_price, x.occurred_on desc))[1]::text, (array_agg(x.occurred_on order by x.unit_price, x.occurred_on desc))[1], (array_agg(x.merchant order by x.unit_price, x.occurred_on desc))[1],
    (array_agg(x.unit_price order by x.occurred_on desc, x.created_at desc))[1]::text, max(x.occurred_on), (array_agg(x.merchant order by x.occurred_on desc, x.created_at desc))[1]
  from private.my_prices x join public.products p on p.id = x.product_id
  where coalesce(btrim(p_search), '') = '' or strpos(lower(p.name), lower(btrim(p_search))) > 0
    or exists (select 1 from private.my_prices y where y.product_id = p.id and strpos(lower(y.merchant), lower(btrim(p_search))) > 0)
  group by p.id, p.name order by max(x.occurred_on) desc, p.name limit 100
$$;

create function public.product_prices(p_product uuid) returns table (occurred_on date, price text, merchant text)
language sql stable set search_path = '' as $$
  select x.occurred_on, x.unit_price::text, x.merchant from private.my_prices x where x.product_id = p_product order by x.occurred_on desc, x.created_at desc limit 100
$$;

-- "These two names are the same product." Later receipts with either name are matched by themselves.
create function public.merge_products(p_from uuid, p_into uuid) returns void
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_name text;
begin
  select name into v_name from public.products where id = p_from and user_id = v_user;
  if v_name is null or p_from = p_into or not exists (select 1 from public.products where id = p_into and user_id = v_user) then
    raise exception 'Choose two different products' using errcode = '22023';
  end if;
  update public.transaction_items set product_id = p_into where product_id = p_from and user_id = v_user;
  update public.product_aliases set product_id = p_into where product_id = p_from and user_id = v_user;
  insert into public.product_aliases (user_id, product_id, alias) values (v_user, p_into, v_name) on conflict do nothing;
  delete from public.products where id = p_from and user_id = v_user;
end $$;

create function private.next_due(p_date date, p_frequency public.recurrence, p_anchor smallint) returns date
language sql immutable set search_path = '' as $$
  select case p_frequency
    when 'weekly' then p_date + 7
    when 'yearly' then (p_date + interval '1 year')::date
    -- The 31st becomes the last day of a short month, and the 31st again after it.
    else (select least(m + (p_anchor - 1), (m + interval '1 month')::date - 1) from (select (date_trunc('month', p_date) + interval '1 month')::date as m) x)
  end
$$;

-- Records every payment that has come due. The row lock and the moved date make a second call add nothing.
create function public.post_recurring() returns int
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_today date := private.my_today(); r public.recurring_transactions; v_added int := 0; v_guard int;
begin
  for r in select * from public.recurring_transactions where user_id = v_user and active and next_due <= v_today for update loop
    v_guard := 0;
    while r.next_due <= v_today and v_guard < 60 and (r.ends_on is null or r.next_due <= r.ends_on) loop
      insert into public.transactions (user_id, type, amount, occurred_on, category_id, payment_method_id, recurring_id, source, note)
      values (v_user, r.type, r.amount, r.next_due, r.category_id, r.payment_method_id, r.id, 'recurring', r.name);
      r.next_due := private.next_due(r.next_due, r.frequency, r.anchor_day);
      v_added := v_added + 1; v_guard := v_guard + 1;
    end loop;
    update public.recurring_transactions set next_due = r.next_due, active = (r.ends_on is null or r.next_due <= r.ends_on) where id = r.id;
  end loop;
  return v_added;
end $$;

create function public.month_days(p_month date) returns table (day date, spent text, income text)
language sql stable set search_path = '' as $$
  select occurred_on, coalesce(sum(amount) filter (where type = 'expense'), 0)::text, coalesce(sum(amount) filter (where type = 'income'), 0)::text
  from public.transactions
  where user_id = (select auth.uid()) and deleted_at is null and occurred_on >= date_trunc('month', p_month)::date and occurred_on < (date_trunc('month', p_month) + interval '1 month')::date
  group by occurred_on order by occurred_on
$$;

-- Spending per month, newest first, for the trend and the forecast. Empty months between records count as zero.
create function public.monthly_spending(p_until date, p_months int default 7, p_category uuid default null) returns table (month date, spent text)
language sql stable set search_path = '' as $$
  with tx as (
    select date_trunc('month', occurred_on)::date as m, amount from public.transactions
    where user_id = (select auth.uid()) and deleted_at is null and type = 'expense' and (p_category is null or category_id = p_category)
      and occurred_on < (date_trunc('month', p_until) + interval '1 month')::date
  )
  select g::date, coalesce((select sum(amount) from tx where tx.m = g::date), 0)::text
  from generate_series(greatest((select min(m) from tx), (date_trunc('month', p_until) - make_interval(months => least(p_months, 36) - 1))::date)::timestamp, date_trunc('month', p_until)::timestamp, interval '1 month') g
  order by 1 desc
$$;

-- A running month is compared with the same number of days of the month before.
create function public.month_analysis(p_month date) returns jsonb
language sql stable set search_path = '' as $$
  with d as (select date_trunc('month', p_month)::date as m, private.my_today() as today),
  r as (select m, (m + interval '1 month')::date as m_end, (m - interval '1 month')::date as p,
      case when date_trunc('month', today)::date = m then least((m - interval '1 month')::date + (today - m) + 1, m) else m end as p_end,
      case when date_trunc('month', today)::date = m then today - m + 1 else (m + interval '1 month')::date - m end as days from d),
  tx as (select t.* from public.transactions t, r where t.user_id = (select auth.uid()) and t.deleted_at is null and t.type = 'expense' and t.occurred_on >= r.p and t.occurred_on < r.m_end),
  cur as (select tx.* from tx, r where tx.occurred_on >= r.m),
  prev as (select tx.* from tx, r where tx.occurred_on < r.p_end)
  select jsonb_build_object(
    'spent', (select coalesce(sum(amount), 0)::text from cur), 'before', (select coalesce(sum(amount), 0)::text from prev), 'days', (select days from r),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category_id', category_id, 'spent', s::text, 'before', b::text) order by s desc), '[]') from (
      select category_id, sum(s) as s, sum(b) as b from (select category_id, amount as s, 0 as b from cur union all select category_id, 0, amount from prev) u group by category_id) c),
    'merchants', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'spent', s::text) order by s desc), '[]') from (
      select m.name, sum(c.amount) as s from cur c join public.merchants m on m.id = c.merchant_id group by m.name order by s desc limit 5) x),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'spent', s::text) order by s desc), '[]') from (
      select coalesce(p.name, 'Not stated') as name, sum(c.amount) as s from cur c left join public.payment_methods p on p.id = c.payment_method_id group by 1) x))
$$;

-- Receipt scanning. The Edge Function calls these as the signed-in person, so it needs no all-powerful key.
create function public.start_scan(p_sha256 text, p_mime text, p_size int, p_filename text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_receipt uuid; v_job uuid; v_used date;
begin
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 1));
  if (select count(*) from public.receipt_processing_jobs where user_id = v_user and created_at > now() - interval '1 day') >= 40 then
    raise exception 'You have scanned 40 receipts today. Try again tomorrow.' using errcode = '22023';
  end if;
  insert into public.receipts (user_id, sha256, mime_type, file_size, original_filename) values (v_user, p_sha256, p_mime, p_size, left(coalesce(nullif(p_filename, ''), 'receipt'), 255))
  on conflict (user_id, sha256) do update set original_filename = public.receipts.original_filename returning id into v_receipt;
  insert into public.receipt_processing_jobs (user_id, receipt_id, status, attempts) values (v_user, v_receipt, 'extracting', 1) returning id into v_job;
  select occurred_on into v_used from public.transactions where receipt_id = v_receipt and user_id = v_user and deleted_at is null limit 1;
  return jsonb_build_object('receipt_id', v_receipt, 'job_id', v_job, 'already_saved_on', v_used);
end $$;

create function public.finish_scan(p_job uuid, p_model text, p_extracted jsonb, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if pg_column_size(p_extracted) > 65536 then raise exception 'Too large' using errcode = '22023'; end if;
  update public.receipt_processing_jobs set status = case when p_error is null then 'needs_review' else 'failed' end::public.job_status,
    model = left(p_model, 60), extracted = p_extracted, error_code = left(p_error, 40)
  where id = p_job and user_id = v_user and status = 'extracting';
end $$;

-- Brings in a Kira backup, already checked and converted by the app. Ids are made from Kira's own, so importing twice adds nothing.
create function public.import_kira(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user(); v_today date := private.my_today(); x jsonb; i jsonb; v_id uuid; v_goal uuid; v_n int := 0; v_entries int := 0; v_goals int := 0; v_recurring int := 0; v_hearts int := 0; v_budget uuid;
begin
  if jsonb_array_length(p -> 'entries') > 20000 then raise exception 'This backup is too large to import at once' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p -> 'categories') loop
    insert into public.categories (user_id, name, emoji) values (v_user, x ->> 'name', x ->> 'emoji') on conflict (user_id, lower(name)) do nothing;
  end loop;

  for x in select value from jsonb_array_elements(p -> 'entries') loop
    v_id := md5(v_user::text || ':kira:' || (x ->> 'id'))::uuid;
    insert into public.transactions (id, user_id, type, amount, occurred_on, note, source, category_id, merchant_id, payment_method_id)
    values (v_id, v_user, (x ->> 'type')::public.transaction_type, (x ->> 'amount')::numeric, (x ->> 'date')::date, x ->> 'note', 'import',
      (select id from public.categories where user_id = v_user and lower(name) = lower(x ->> 'category')), public.ensure_merchant(x ->> 'merchant'),
      (select id from public.payment_methods where user_id = v_user and lower(name) = lower(x ->> 'payment')))
    on conflict (id) do nothing;
    get diagnostics v_n = row_count;
    if v_n = 1 then
      v_entries := v_entries + 1;
      if jsonb_array_length(x -> 'items') > 0 then
        perform public.save_transaction(v_id, jsonb_build_object('type', x ->> 'type', 'amount', x ->> 'amount', 'occurred_on', x ->> 'date', 'note', x ->> 'note', 'merchant', x ->> 'merchant',
          'category_id', t.category_id, 'payment_method_id', t.payment_method_id), x -> 'items') from public.transactions t where t.id = v_id;
      end if;
    end if;
  end loop;

  for x in select value from jsonb_array_elements(p -> 'goals') loop
    v_goal := md5(v_user::text || ':kira-goal:' || (x ->> 'name'))::uuid;
    insert into public.savings_goals (id, user_id, name, target_amount, target_date) values (v_goal, v_user, x ->> 'name', (x ->> 'target')::numeric, (x ->> 'due')::date) on conflict (id) do nothing;
    get diagnostics v_n = row_count;
    if v_n = 1 then
      v_goals := v_goals + 1;
      insert into public.savings_contributions (user_id, goal_id, amount, contributed_on) select v_user, v_goal, (h ->> 'amount')::numeric, (h ->> 'date')::date from jsonb_array_elements(x -> 'history') h;
    end if;
  end loop;

  for x in select value from jsonb_array_elements(p -> 'recurring') loop
    insert into public.recurring_transactions (id, user_id, name, type, amount, frequency, anchor_day, next_due, category_id)
    values (md5(v_user::text || ':kira-rec:' || (x ->> 'name') || (x ->> 'day'))::uuid, v_user, x ->> 'name', (x ->> 'type')::public.transaction_type, (x ->> 'amount')::numeric, 'monthly', (x ->> 'day')::smallint, (x ->> 'next')::date,
      (select id from public.categories where user_id = v_user and lower(name) = lower(x ->> 'category'))) on conflict (id) do nothing;
    get diagnostics v_n = row_count; v_recurring := v_recurring + v_n;
  end loop;

  insert into public.saved_routes (id, user_id, name, origin, destination, distance_km, litres_per_100km, petrol_price, toll_amount, round_trip)
  select md5(v_user::text || ':kira-route:' || (r ->> 'name'))::uuid, v_user, r ->> 'name', '', '', (r ->> 'km')::numeric, (r ->> 'per100')::numeric, (r ->> 'petrol')::numeric, (r ->> 'toll')::numeric, (r ->> 'round_trip')::boolean
  from jsonb_array_elements(p -> 'routes') r on conflict (id) do nothing;

  -- An existing budget is never replaced.
  if (p ->> 'budget')::numeric > 0 then
    insert into public.budgets (user_id, month, total_amount) values (v_user, date_trunc('month', v_today)::date, (p ->> 'budget')::numeric) on conflict (user_id, month) do nothing returning id into v_budget;
    if v_budget is not null then
      insert into public.budget_categories (user_id, budget_id, category_id, amount)
      select v_user, v_budget, c.id, sum((b ->> 'amount')::numeric) from jsonb_array_elements(p -> 'limits') b join public.categories c on c.user_id = v_user and lower(c.name) = lower(b ->> 'category') group by c.id;
    end if;
  end if;

  for x in select value from jsonb_array_elements(p -> 'hearts') loop
    continue when (x ->> 'date')::date > v_today;
    insert into public.love_checkins (user_id, checkin_date) values (v_user, (x ->> 'date')::date) on conflict do nothing;
    get diagnostics v_n = row_count; v_hearts := v_hearts + v_n;
    if v_n = 1 and x ->> 'message' <> '' then insert into public.love_memories (user_id, memory_date, body) values (v_user, (x ->> 'date')::date, x ->> 'message'); end if;
  end loop;
  if v_hearts > 0 then perform private.count_hearts(v_user); end if;
  return jsonb_build_object('entries', v_entries, 'known', jsonb_array_length(p -> 'entries') - v_entries, 'goals', v_goals, 'recurring', v_recurring, 'hearts', v_hearts);
end $$;

-- Streak and rewards, worked out from the hearts. Shared by love_checkin and the import.
create function private.count_hearts(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  with runs as (select checkin_date, checkin_date - (row_number() over (order by checkin_date))::int as grp from public.love_checkins where user_id = p_user),
  lengths as (select max(checkin_date) as last, count(*)::int as len from runs group by grp)
  update public.love_streaks set current_streak = (select len from lengths order by last desc limit 1), longest_streak = (select max(len) from lengths),
    total_hearts = (select sum(len) from lengths), last_checkin = (select max(last) from lengths), updated_at = now() where user_id = p_user;
  insert into public.love_rewards (user_id, reward_key)
  select p_user, r.key from public.love_streaks s, (values ('first_heart', 1, 0), ('berry_heart', 0, 7), ('blossom_heart', 0, 14), ('golden_heart', 0, 30), ('garden_30', 30, 0), ('garden_100', 100, 0)) r (key, total, streak)
  where s.user_id = p_user and s.total_hearts >= r.total and s.longest_streak >= r.streak on conflict do nothing;
end $$;

create or replace function public.love_checkin(p_date date default null, p_source public.checkin_source default 'app') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_today date := private.my_today(); v_date date := coalesce(p_date, private.my_today()); v_new boolean; s public.love_streaks;
begin
  if v_date > v_today or v_date < v_today - 7 then raise exception 'That day can no longer be saved' using errcode = '22023'; end if;
  perform 1 from public.love_streaks where user_id = v_user for update; -- app and widget tapping together wait in line
  insert into public.love_checkins (user_id, checkin_date, source) values (v_user, v_date, p_source) on conflict do nothing;
  v_new := found;
  if v_new then perform private.count_hearts(v_user); end if;
  select * into s from public.love_streaks where user_id = v_user;
  return jsonb_build_object('new', v_new, 'date', v_date, 'today', v_today, 'current_streak', s.current_streak,
    'longest_streak', s.longest_streak, 'total_hearts', s.total_hearts, 'last_checkin', s.last_checkin);
end $$;

-- Same as before, without price_history and with the scan jobs.
create or replace function public.export_my_data() returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_user uuid := private.require_user(); t text; v_rows jsonb; v_out jsonb := jsonb_build_object('exported_at', now(), 'format', 2);
begin
  select to_jsonb(p) into v_rows from public.profiles p where id = v_user;
  v_out := v_out || jsonb_build_object('profile', v_rows);
  foreach t in array array['categories','payment_methods','merchants','recurring_transactions','transactions','transaction_items','receipts','receipt_processing_jobs','products','product_aliases','budgets','budget_categories','savings_goals','savings_contributions','saved_routes','notification_preferences','love_checkins','love_streaks','love_rewards','love_memories','audit_logs'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1', t) into v_rows using v_user;
    v_out := v_out || jsonb_build_object(t, v_rows);
  end loop;
  return v_out;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.save_transaction(uuid, jsonb, jsonb), public.price_list(text), public.product_prices(uuid), public.merge_products(uuid, uuid), public.post_recurring(),
  public.month_days(date), public.monthly_spending(date, int, uuid), public.month_analysis(date), public.start_scan(text, text, int, text), public.finish_scan(uuid, text, jsonb, text), public.import_kira(jsonb) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.my_today(), private.next_due(date, public.recurrence, smallint) to authenticated;
