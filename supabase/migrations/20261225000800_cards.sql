-- Home-screen cards. A card is a payment method with a balance; balances live in their own owner-only table,
-- because a partner may read payment method names on shared records.
create table public.cards (
  payment_method_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  opening_balance numeric(12,2) not null default 0,
  color text not null default '#B8325A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  foreign key (payment_method_id, user_id) references public.payment_methods (id, user_id) on delete cascade
);
create index on public.cards (user_id);
alter table public.cards enable row level security;
grant select, insert, update, delete on public.cards to authenticated;
create policy "owner reads" on public.cards for select to authenticated using (user_id = (select auth.uid()));
create policy "owner adds" on public.cards for insert to authenticated with check (user_id = (select auth.uid()));
create policy "owner edits" on public.cards for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner removes" on public.cards for delete to authenticated using (user_id = (select auth.uid()));

-- p_balance is what the person sees in the bank today; the opening balance is worked out from it.
create function public.save_card(p_id uuid, p_name text, p_kind public.payment_kind, p_color text, p_balance numeric) returns uuid
language plpgsql set search_path = '' as $$
declare v_user uuid := private.require_user(); v_id uuid := p_id; v_net numeric;
begin
  if v_id is null then
    insert into public.payment_methods (user_id, name, kind) values (v_user, btrim(p_name), p_kind)
    on conflict (user_id, lower(name)) do update set archived_at = null, kind = excluded.kind returning id into v_id;
  else
    update public.payment_methods set name = btrim(p_name), kind = p_kind where id = v_id and user_id = v_user;
    if not found then raise exception 'Card not found' using errcode = '22023'; end if;
  end if;
  select coalesce(sum(case when type = 'income' then amount else -amount end), 0) into v_net
  from public.transactions where user_id = v_user and payment_method_id = v_id and deleted_at is null and occurred_on <= private.my_today();
  insert into public.cards (payment_method_id, user_id, opening_balance, color) values (v_id, v_user, p_balance - v_net, p_color)
  on conflict (payment_method_id) do update set opening_balance = excluded.opening_balance, color = excluded.color;
  return v_id;
end $$;

-- Everything the home screen shows for one pay cycle. p_prev_from is the start of the cycle before.
create function public.dashboard(p_from date, p_to date, p_prev_from date) returns jsonb
language sql stable set search_path = '' as $$
  with tx as (select * from public.transactions where user_id = (select auth.uid()) and deleted_at is null),
  cur as (select * from tx where occurred_on between p_from and p_to)
  select jsonb_build_object(
    'income', (select coalesce(sum(amount) filter (where type = 'income'), 0)::text from cur),
    'expense', (select coalesce(sum(amount) filter (where type = 'expense'), 0)::text from cur),
    'prev_income', (select coalesce(sum(amount) filter (where type = 'income'), 0)::text from tx where occurred_on >= p_prev_from and occurred_on < p_from),
    'prev_expense', (select coalesce(sum(amount) filter (where type = 'expense'), 0)::text from tx where occurred_on >= p_prev_from and occurred_on < p_from),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category_id', category_id, 'spent', s::text) order by s desc), '[]') from (
      select category_id, sum(amount) as s from cur where type = 'expense' group by category_id) g),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'color', c.color,
        'balance', (c.opening_balance + coalesce((select sum(case when type = 'income' then amount else -amount end) from tx where tx.payment_method_id = p.id and occurred_on <= private.my_today()), 0))::text,
        'in', coalesce((select sum(amount) from cur where cur.payment_method_id = p.id and type = 'income'), 0)::text,
        'out', coalesce((select sum(amount) from cur where cur.payment_method_id = p.id and type = 'expense'), 0)::text) order by c.created_at, p.name), '[]')
      from public.cards c join public.payment_methods p on p.id = c.payment_method_id where c.user_id = (select auth.uid()) and p.archived_at is null))
$$;
revoke execute on function public.save_card(uuid, text, public.payment_kind, text, numeric), public.dashboard(date, date, date) from public, anon;
grant execute on function public.save_card(uuid, text, public.payment_kind, text, numeric), public.dashboard(date, date, date) to authenticated;

create or replace function public.export_my_data() returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_user uuid := private.require_user(); t text; v_rows jsonb; v_out jsonb := jsonb_build_object('exported_at', now(), 'format', 2);
begin
  select to_jsonb(p) into v_rows from public.profiles p where id = v_user;
  v_out := v_out || jsonb_build_object('profile', v_rows);
  foreach t in array array['categories','payment_methods','cards','merchants','recurring_transactions','transactions','transaction_items','receipts','receipt_processing_jobs','products','product_aliases','budgets','budget_categories','savings_goals','savings_contributions','saved_routes','notification_preferences','love_checkins','love_streaks','love_rewards','love_memories','audit_logs'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where user_id = $1', t) into v_rows using v_user;
    v_out := v_out || jsonb_build_object(t, v_rows);
  end loop;
  return v_out;
end $$;
