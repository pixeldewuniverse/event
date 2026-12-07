-- Card templates: per-event design image for QR tickets.
-- Run once in Supabase -> SQL Editor (after schema.sql). Safe to re-run.
-- Also included in schema.sql for new projects.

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
