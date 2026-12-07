-- Event Check-in schema
-- Run once in Supabase Dashboard -> SQL Editor. Safe to re-run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Admins: only users listed here can see or change event data.
-- Add yourself after signing up:  insert into public.admins (user_id, email)
--   select id, email from auth.users where email = 'you@example.com';
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  event_date date,
  event_time text,
  venue text,
  description text,
  code_prefix text not null default 'TK',
  wa_template text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.events enable row level security;

drop policy if exists "admins select events" on public.events;
drop policy if exists "admins insert events" on public.events;
drop policy if exists "admins update events" on public.events;
drop policy if exists "admins delete events" on public.events;
create policy "admins select events" on public.events for select to authenticated using (public.is_admin());
create policy "admins insert events" on public.events for insert to authenticated with check (public.is_admin());
create policy "admins update events" on public.events for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete events" on public.events for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Participants (one row = one ticket)
-- token is the secret in the ticket link and QR; code is the human ID (YG-001).
-- ---------------------------------------------------------------------------
create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  code text not null,
  name text not null,
  phone text,
  email text,
  instagram text,
  payment_status text,
  note text,
  token uuid not null default gen_random_uuid() unique,
  sent_at timestamptz,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (event_id, code)
);
create index if not exists participants_event_idx on public.participants(event_id);
alter table public.participants enable row level security;

drop policy if exists "admins select participants" on public.participants;
drop policy if exists "admins insert participants" on public.participants;
drop policy if exists "admins update participants" on public.participants;
drop policy if exists "admins delete participants" on public.participants;
create policy "admins select participants" on public.participants for select to authenticated using (public.is_admin());
create policy "admins insert participants" on public.participants for insert to authenticated with check (public.is_admin());
create policy "admins update participants" on public.participants for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete participants" on public.participants for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Public ticket lookup: anyone holding the token sees only their own ticket.
-- ---------------------------------------------------------------------------
create or replace function public.get_ticket(p_token uuid)
returns table (
  name text,
  code text,
  checked_in_at timestamptz,
  event_name text,
  event_date date,
  event_time text,
  venue text,
  description text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.name, p.code, p.checked_in_at, e.name, e.event_date, e.event_time, e.venue, e.description
  from public.participants p
  join public.events e on e.id = p.event_id
  where p.token = p_token;
$$;
revoke all on function public.get_ticket(uuid) from public;
grant execute on function public.get_ticket(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Check-in: atomic, refuses double check-in, reports tickets from other events.
-- Pass p_token (from the QR link) or p_code (typed ID / legacy QR).
-- ---------------------------------------------------------------------------
create or replace function public.check_in(p_event uuid, p_token uuid default null, p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.participants;
  ev_name text;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_token is not null then
    select * into r from public.participants where token = p_token;
  else
    select * into r from public.participants
    where event_id = p_event and upper(code) = upper(trim(p_code));
  end if;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if r.event_id <> p_event then
    select name into ev_name from public.events where id = r.event_id;
    return jsonb_build_object('status', 'wrong_event', 'name', r.name, 'code', r.code, 'event_name', ev_name);
  end if;

  if r.checked_in_at is null then
    update public.participants
       set checked_in_at = now(), checked_in_by = auth.uid()
     where id = r.id and checked_in_at is null
    returning * into r;
    if found then
      return jsonb_build_object('status', 'ok', 'name', r.name, 'code', r.code,
        'checked_in_at', r.checked_in_at, 'payment_status', r.payment_status);
    end if;
    select * into r from public.participants where id = r.id;
  end if;

  return jsonb_build_object('status', 'already', 'name', r.name, 'code', r.code,
    'checked_in_at', r.checked_in_at, 'payment_status', r.payment_status);
end;
$$;
revoke all on function public.check_in(uuid, uuid, text) from public;
grant execute on function public.check_in(uuid, uuid, text) to authenticated;

-- Live updates for scanners and the dashboard
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'participants'
  ) then
    alter publication supabase_realtime add table public.participants;
  end if;
end $$;
