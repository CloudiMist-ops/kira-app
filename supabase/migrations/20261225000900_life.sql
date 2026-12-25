-- Monthly commitments (bills, debts, family money) with a paid tick, and one table for the household planner.
create table public.commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'commitment' check (kind in ('commitment', 'utility', 'debt', 'family')),
  name text not null check (char_length(name) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0),
  due_day smallint not null default 1 check (due_day between 1 and 31),
  total_owed numeric(12,2) check (total_owed > 0), -- debts only
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.commitments (user_id);

create table public.commitment_payments (
  commitment_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  transaction_id uuid not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now(),
  primary key (commitment_id, month),
  foreign key (commitment_id, user_id) references public.commitments (id, user_id) on delete cascade,
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade
);
create index on public.commitment_payments (user_id);
create index on public.commitment_payments (transaction_id);

create table public.planner_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  visibility public.visibility not null default 'private',
  kind text not null check (kind in ('task', 'stock', 'vehicle', 'day', 'meal', 'wedding')),
  title text not null check (char_length(title) between 1 and 120),
  on_date date check (on_date between '2000-01-01' and '2100-12-31'),
  done boolean not null default false,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.planner_items (user_id, kind, on_date);
create trigger touch before update on public.planner_items for each row execute function private.touch_updated_at();

do $$
declare t text;
begin
  foreach t in array array['commitments','commitment_payments','planner_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
    execute format('create policy "owner adds" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "owner removes" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['commitments','commitment_payments'] loop
    execute format('create policy "owner reads" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;
grant update (name, kind, amount, due_day, total_owed, archived_at) on public.commitments to authenticated;
create policy "owner edits" on public.commitments for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A shared planner item can be seen and ticked by both people. Only the owner can unshare or delete it.
create policy "own or shared reads" on public.planner_items for select to authenticated
  using (user_id = (select auth.uid()) or (visibility = 'shared' and user_id = (select private.partner_id())));
grant update (title, on_date, done, data, visibility) on public.planner_items to authenticated;
create policy "own or shared edits" on public.planner_items for update to authenticated
  using (user_id = (select auth.uid()) or (visibility = 'shared' and user_id = (select private.partner_id())))
  with check (user_id = (select auth.uid()) or (visibility = 'shared' and user_id = (select private.partner_id())));

-- Ticking "paid" writes the expense; unticking removes it again.
create function public.set_commitment_paid(p_id uuid, p_month date, p_paid boolean) returns void
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); c public.commitments; v_month date := date_trunc('month', p_month)::date; v_tx uuid;
begin
  select * into c from public.commitments where id = p_id and user_id = v_user for update;
  if not found then raise exception 'Not found' using errcode = '22023'; end if;
  select transaction_id into v_tx from public.commitment_payments where commitment_id = p_id and month = v_month;
  if v_tx is not null and not exists (select 1 from public.transactions where id = v_tx and deleted_at is null) then
    delete from public.commitment_payments where commitment_id = p_id and month = v_month; v_tx := null;
  end if;
  if p_paid and v_tx is null then
    insert into public.transactions (user_id, type, amount, occurred_on, note, category_id)
    values (v_user, 'expense', c.amount, private.my_today(), c.name,
      (select id from public.categories where user_id = v_user and name in ('Bil & Utiliti', 'Others') order by name limit 1))
    returning id into v_tx;
    insert into public.commitment_payments (commitment_id, user_id, month, transaction_id, amount) values (p_id, v_user, v_month, v_tx, c.amount);
  elsif not p_paid and v_tx is not null then
    update public.transactions set deleted_at = now() where id = v_tx and user_id = v_user;
    delete from public.commitment_payments where commitment_id = p_id and month = v_month;
  end if;
end $$;

-- A deleted record no longer counts as a payment.
create function public.commitment_list(p_month date) returns table (id uuid, kind text, name text, amount text, due_day smallint, total_owed text, paid_total text, paid boolean)
language sql stable set search_path = '' as $$
  with p as (select cp.commitment_id, cp.month, cp.amount from public.commitment_payments cp
    join public.transactions t on t.id = cp.transaction_id and t.deleted_at is null where cp.user_id = (select auth.uid()))
  select c.id, c.kind, c.name, c.amount::text, c.due_day, c.total_owed::text,
    coalesce((select sum(p.amount) from p where p.commitment_id = c.id), 0)::text,
    exists (select 1 from p where p.commitment_id = c.id and p.month = date_trunc('month', p_month)::date)
  from public.commitments c where c.user_id = (select auth.uid()) and c.archived_at is null
  order by c.due_day, c.name
$$;
revoke execute on function public.set_commitment_paid(uuid, date, boolean), public.commitment_list(date) from public, anon;
grant execute on function public.set_commitment_paid(uuid, date, boolean), public.commitment_list(date) to authenticated;

create or replace function public.export_my_data() returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_user uuid := private.require_user(); t text; v_rows jsonb; v_out jsonb := jsonb_build_object('exported_at', now(), 'format', 2);
begin
  select to_jsonb(p) into v_rows from public.profiles p where id = v_user;
  v_out := v_out || jsonb_build_object('profile', v_rows);
  foreach t in array array['categories','payment_methods','cards','commitments','commitment_payments','planner_items','merchants','recurring_transactions','transactions','transaction_items','receipts','receipt_processing_jobs','products','product_aliases','budgets','budget_categories','savings_goals','savings_contributions','saved_routes','notification_preferences','love_checkins','love_streaks','love_rewards','love_memories','audit_logs'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1', t) into v_rows using v_user;
    v_out := v_out || jsonb_build_object(t, v_rows);
  end loop;
  return v_out;
end $$;

-- Everything recorded before a date, for "brought forward" and the all-time balance.
create function public.balance_before(p_date date) returns numeric language sql stable set search_path = '' as $$
  select coalesce(sum(case when type = 'income' then amount else -amount end), 0) from public.transactions
  where user_id = (select auth.uid()) and deleted_at is null and occurred_on < p_date
$$;
revoke execute on function public.balance_before(date) from public, anon;
grant execute on function public.balance_before(date) to authenticated;


-- Disconnecting also makes shared planner items private, so a later partner never sees them.
create or replace function private.unshare_on_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_users uuid[];
begin
  select array_agg(user_id) || old.user_id into v_users from public.household_members where household_id = old.household_id;
  v_users := coalesce(v_users, array[old.user_id]);
  update public.transactions set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.budgets set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.savings_goals set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.love_memories set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  update public.planner_items set visibility = 'private' where user_id = any (v_users) and visibility = 'shared';
  return null;
end $$;
