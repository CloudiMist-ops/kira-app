-- Row Level Security and grants. Access is opt-in: start from nothing, then allow.

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- The owner may read and write.
  foreach t in array array['categories','payment_methods','merchants','recurring_transactions','transactions','transaction_items','budgets','budget_categories','savings_goals','savings_contributions','saved_routes','products','product_aliases','love_memories'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "owner reads" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "owner adds" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "owner edits" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;

  -- The owner may only read; rows are written by the server or by checked functions.
  foreach t in array array['receipts','receipt_processing_jobs','price_history','google_drive_connections','love_checkins','love_streaks','love_rewards','audit_logs'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "owner reads" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;

  -- The partner may read rows the owner has shared.
  foreach t in array array['budgets','savings_goals','love_memories'] loop
    execute format('create policy "partner reads shared" on public.%I for select to authenticated using (visibility = ''shared'' and user_id = (select private.partner_id()))', t);
  end loop;
  -- Hearts are the shared part of the app, so partners always see each other's.
  foreach t in array array['love_checkins','love_streaks'] loop
    execute format('create policy "partner reads" on public.%I for select to authenticated using (user_id = (select private.partner_id()))', t);
  end loop;
end $$;

create policy "partner reads shared" on public.transactions for select to authenticated
  using (visibility = 'shared' and deleted_at is null and user_id = (select private.partner_id()));

-- Children of shared rows. The inner query runs under the parent's own policies.
create policy "partner reads shared" on public.transaction_items for select to authenticated
  using (user_id = (select private.partner_id()) and exists (select 1 from public.transactions t where t.id = transaction_id));
create policy "partner reads shared" on public.budget_categories for select to authenticated
  using (user_id = (select private.partner_id()) and exists (select 1 from public.budgets b where b.id = budget_id));
create policy "partner reads shared" on public.savings_contributions for select to authenticated
  using (user_id = (select private.partner_id()) and exists (select 1 from public.savings_goals g where g.id = goal_id));

-- Labels are visible only when a shared transaction (or shared budget) uses them.
create policy "partner reads used" on public.categories for select to authenticated
  using (user_id = (select private.partner_id()) and (
    exists (select 1 from public.transactions t where t.category_id = categories.id and t.user_id = categories.user_id)
    or exists (select 1 from public.budget_categories b where b.category_id = categories.id and b.user_id = categories.user_id)));
create policy "partner reads used" on public.merchants for select to authenticated
  using (user_id = (select private.partner_id()) and exists (select 1 from public.transactions t where t.merchant_id = merchants.id and t.user_id = merchants.user_id));
create policy "partner reads used" on public.payment_methods for select to authenticated
  using (user_id = (select private.partner_id()) and exists (select 1 from public.transactions t where t.payment_method_id = payment_methods.id and t.user_id = payment_methods.user_id));

grant select on public.profiles to authenticated;
grant update (display_name, time_zone, theme) on public.profiles to authenticated;
create policy "self or partner reads" on public.profiles for select to authenticated using (id = (select auth.uid()) or id = (select private.partner_id()));
create policy "self edits" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.notification_preferences to authenticated;
grant update (budget_alerts, bill_reminders, love_reminder, love_reminder_time) on public.notification_preferences to authenticated;
create policy "self reads" on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "self edits" on public.notification_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.households, public.household_members to authenticated;
create policy "members read" on public.households for select to authenticated using (id = (select private.my_household_id()));
create policy "members read" on public.household_members for select to authenticated using (household_id = (select private.my_household_id()));
-- household_invitations: no policy and no grant on purpose. Only the functions below touch it.
