-- Event Check-in schema
-- Run once in Supabase Dashboard -> SQL Editor. Safe to re-run.
-- All objects are prefixed checkin_ so this can share a project with other apps.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Admins: only users listed here can see or change event data.
-- Add yourself after signing up:  insert into public.checkin_admins (user_id, email)
--   select id, email from auth.users where email = 'you@example.com';
-- ---------------------------------------------------------------------------
create table if not exists public.checkin_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.checkin_admins enable row level security;

create or replace function public.checkin_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.checkin_admins where user_id = auth.uid());
$$;
grant execute on function public.checkin_is_admin() to authenticated;

drop policy if exists "checkin admins read self" on public.checkin_admins;
create policy "checkin admins read self" on public.checkin_admins
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create table if not exists public.checkin_events (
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
alter table public.checkin_events enable row level security;

drop policy if exists "checkin admins select events" on public.checkin_events;
drop policy if exists "checkin admins insert events" on public.checkin_events;
drop policy if exists "checkin admins update events" on public.checkin_events;
drop policy if exists "checkin admins delete events" on public.checkin_events;
create policy "checkin admins select events" on public.checkin_events for select to authenticated using (public.checkin_is_admin());
create policy "checkin admins insert events" on public.checkin_events for insert to authenticated with check (public.checkin_is_admin());
create policy "checkin admins update events" on public.checkin_events for update to authenticated using (public.checkin_is_admin()) with check (public.checkin_is_admin());
create policy "checkin admins delete events" on public.checkin_events for delete to authenticated using (public.checkin_is_admin());

-- ---------------------------------------------------------------------------
-- Participants (one row = one ticket)
-- token is the secret in the ticket link and QR; code is the human ID (YG-001).
-- ---------------------------------------------------------------------------
create table if not exists public.checkin_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.checkin_events(id) on delete cascade,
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
create index if not exists checkin_participants_event_idx on public.checkin_participants(event_id);
alter table public.checkin_participants enable row level security;

drop policy if exists "checkin admins select participants" on public.checkin_participants;
drop policy if exists "checkin admins insert participants" on public.checkin_participants;
drop policy if exists "checkin admins update participants" on public.checkin_participants;
drop policy if exists "checkin admins delete participants" on public.checkin_participants;
create policy "checkin admins select participants" on public.checkin_participants for select to authenticated using (public.checkin_is_admin());
create policy "checkin admins insert participants" on public.checkin_participants for insert to authenticated with check (public.checkin_is_admin());
create policy "checkin admins update participants" on public.checkin_participants for update to authenticated using (public.checkin_is_admin()) with check (public.checkin_is_admin());
create policy "checkin admins delete participants" on public.checkin_participants for delete to authenticated using (public.checkin_is_admin());

-- Public ticket lookup and card templates: see card-template.sql (included below)

-- ---------------------------------------------------------------------------
-- Check-in: atomic, refuses double check-in, reports tickets from other events.
-- Pass p_token (from the QR link) or p_code (typed ID / legacy QR).
-- ---------------------------------------------------------------------------
create or replace function public.checkin_check_in(p_event uuid, p_token uuid default null, p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.checkin_participants;
  ev_name text;
begin
  if not public.checkin_is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_token is not null then
    select * into r from public.checkin_participants where token = p_token;
  else
    select * into r from public.checkin_participants
    where event_id = p_event and upper(code) = upper(trim(p_code));
  end if;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if r.event_id <> p_event then
    select name into ev_name from public.checkin_events where id = r.event_id;
    return jsonb_build_object('status', 'wrong_event', 'name', r.name, 'code', r.code, 'event_name', ev_name);
  end if;

  if r.checked_in_at is null then
    update public.checkin_participants
       set checked_in_at = now(), checked_in_by = auth.uid()
     where id = r.id and checked_in_at is null
    returning * into r;
    if found then
      return jsonb_build_object('status', 'ok', 'name', r.name, 'code', r.code,
        'checked_in_at', r.checked_in_at, 'payment_status', r.payment_status);
    end if;
    select * into r from public.checkin_participants where id = r.id;
  end if;

  return jsonb_build_object('status', 'already', 'name', r.name, 'code', r.code,
    'checked_in_at', r.checked_in_at, 'payment_status', r.payment_status);
end;
$$;
revoke all on function public.checkin_check_in(uuid, uuid, text) from public;
grant execute on function public.checkin_check_in(uuid, uuid, text) to authenticated;

-- Live updates for scanners and the dashboard
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checkin_participants'
  ) then
    alter publication supabase_realtime add table public.checkin_participants;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Card templates + public ticket lookup
-- ---------------------------------------------------------------------------

alter table public.checkin_events add column if not exists template_url text;
alter table public.checkin_events add column if not exists card_layout jsonb;

-- Ticket page needs the template too. Return type changes, so drop first.
drop function if exists public.checkin_get_ticket(uuid);
create function public.checkin_get_ticket(p_token uuid)
returns table (
  name text,
  code text,
  checked_in_at timestamptz,
  event_name text,
  event_date date,
  event_time text,
  venue text,
  description text,
  template_url text,
  card_layout jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select p.name, p.code, p.checked_in_at, e.name, e.event_date, e.event_time, e.venue, e.description,
         e.template_url, e.card_layout
  from public.checkin_participants p
  join public.checkin_events e on e.id = p.event_id
  where p.token = p_token;
$$;
revoke all on function public.checkin_get_ticket(uuid) from public;
grant execute on function public.checkin_get_ticket(uuid) to anon, authenticated;

-- Public bucket for template images (read by anyone with the URL, written by admins only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('checkin-templates', 'checkin-templates', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "checkin admins read templates" on storage.objects;
drop policy if exists "checkin admins upload templates" on storage.objects;
drop policy if exists "checkin admins update templates" on storage.objects;
drop policy if exists "checkin admins delete templates" on storage.objects;
create policy "checkin admins read templates" on storage.objects
  for select to authenticated using (bucket_id = 'checkin-templates' and public.checkin_is_admin());
create policy "checkin admins upload templates" on storage.objects
  for insert to authenticated with check (bucket_id = 'checkin-templates' and public.checkin_is_admin());
create policy "checkin admins update templates" on storage.objects
  for update to authenticated using (bucket_id = 'checkin-templates' and public.checkin_is_admin());
create policy "checkin admins delete templates" on storage.objects
  for delete to authenticated using (bucket_id = 'checkin-templates' and public.checkin_is_admin());
