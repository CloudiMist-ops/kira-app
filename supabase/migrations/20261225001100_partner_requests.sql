-- Partner linking by request: invite by Google/sign-in email or by username; the other person accepts.
-- Replaces the one-time code. Clients cannot touch the table; everything goes through the functions below.
drop function public.invite_partner(text);
drop function public.accept_invite(text);
drop table public.household_invitations;

alter table public.profiles add column username text unique check (username ~ '^[a-z0-9_.]{3,20}$');

create table public.partner_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid references auth.users (id) on delete cascade, -- set when invited by username
  to_email text,                                             -- set when invited by email
  to_label text not null,                                    -- what the sender typed
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);
create index on public.partner_requests (from_user, created_at);
create index on public.partner_requests (to_user) where status = 'pending';
create index on public.partner_requests (to_email) where status = 'pending';
alter table public.partner_requests enable row level security;
revoke all on public.partner_requests from anon, authenticated;

-- Only a confirmed address counts, so nobody can sign up with your email and take your invitation.
create function private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = (select auth.uid()) and email_confirmed_at is not null
$$;

create function public.set_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_name text := lower(ltrim(btrim(coalesce(p_username, '')), '@'));
begin
  if v_name !~ '^[a-z0-9_.]{3,20}$' then raise exception 'Use 3 to 20 letters, numbers, dots or underscores' using errcode = '22023'; end if;
  begin
    update public.profiles set username = v_name where id = v_user;
  exception when unique_violation then
    raise exception 'That username is taken' using errcode = '22023';
  end;
  return v_name;
end $$;

-- The answer is the same whether or not the account exists.
create function public.send_partner_request(p_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_to text := lower(btrim(coalesce(p_to, ''))); v_email text; v_target uuid;
begin
  if private.partner_id() is not null then raise exception 'You are already connected to a partner' using errcode = '22023'; end if;
  if v_to ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(v_to) <= 254 then
    v_email := v_to;
    if v_email = private.my_email() then raise exception 'You cannot invite yourself' using errcode = '22023'; end if;
  else
    v_to := ltrim(v_to, '@');
    if v_to !~ '^[a-z0-9_.]{3,20}$' then raise exception 'Enter an email or a username' using errcode = '22023'; end if;
    select id into v_target from public.profiles where username = v_to;
    if v_target = v_user then raise exception 'You cannot invite yourself' using errcode = '22023'; end if;
  end if;
  if (select count(*) from public.partner_requests where from_user = v_user and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many requests today. Try again tomorrow.' using errcode = '22023';
  end if;
  update public.partner_requests set status = 'cancelled' where from_user = v_user and status = 'pending'; -- one at a time
  insert into public.partner_requests (from_user, to_user, to_email, to_label) values (v_user, v_target, v_email, v_to);
end $$;

create function public.my_partner_requests() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_email text := private.my_email();
begin
  return jsonb_build_object(
    'username', (select username from public.profiles where id = v_user),
    'connected', private.partner_id() is not null,
    'outgoing', (select jsonb_build_object('id', r.id, 'to', r.to_label, 'status', r.status)
      from public.partner_requests r
      where r.from_user = v_user and r.status in ('pending', 'declined') and r.expires_at > now()
      order by r.created_at desc limit 1),
    'incoming', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', p.display_name, 'email', lower(u.email)) order by r.created_at desc), '[]')
      from public.partner_requests r
      join public.profiles p on p.id = r.from_user
      join auth.users u on u.id = r.from_user
      where r.status = 'pending' and r.expires_at > now() and r.from_user <> v_user
        and (r.to_user = v_user or r.to_email = v_email)));
end $$;

create function public.answer_partner_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); r public.partner_requests; v_home uuid;
begin
  select * into r from public.partner_requests
  where id = p_id and status = 'pending' and expires_at > now() and from_user <> v_user
    and (to_user = v_user or to_email = private.my_email())
  for update;
  if r.id is null then raise exception 'This request is no longer available' using errcode = '22023'; end if;
  if not coalesce(p_accept, false) then
    update public.partner_requests set status = 'declined' where id = r.id;
    return;
  end if;
  if private.partner_id() is not null then raise exception 'You are already connected to a partner' using errcode = '22023'; end if;
  if exists (select 1 from public.household_members a join public.household_members b on b.household_id = a.household_id and b.user_id <> a.user_id where a.user_id = r.from_user) then
    raise exception 'This request is no longer available' using errcode = '22023';
  end if;
  delete from public.households h where exists (select 1 from public.household_members m where m.household_id = h.id and m.user_id in (v_user, r.from_user));
  insert into public.households (name, created_by) values ('Our Little World', r.from_user) returning id into v_home;
  insert into public.household_members (household_id, user_id, role) values (v_home, r.from_user, 'owner'), (v_home, v_user, 'partner');
  update public.partner_requests set status = 'accepted' where id = r.id;
  update public.partner_requests set status = 'cancelled' where status = 'pending' and from_user in (v_user, r.from_user);
end $$;

create function public.cancel_partner_request(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  update public.partner_requests set status = 'cancelled' where id = p_id and from_user = v_user;
end $$;

revoke execute on function public.set_username(text), public.send_partner_request(text), public.my_partner_requests(),
  public.answer_partner_request(uuid, boolean), public.cancel_partner_request(uuid), private.my_email() from public, anon;
grant execute on function public.set_username(text), public.send_partner_request(text), public.my_partner_requests(),
  public.answer_partner_request(uuid, boolean), public.cancel_partner_request(uuid) to authenticated;
