# Event Check-in

Create events, import participants, send each person a QR ticket over WhatsApp, and scan them in at the door. Several scanner phones stay in sync in real time.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Realtime) · Vercel.

## Features

- **Events**: create any number; name, date, time, venue, info for participants, ticket code prefix (`YG-001`), custom WhatsApp message.
- **Participants**: import CSV or paste from a spreadsheet. A header row with `Name`/`Nama` is detected even below a title row; recognised columns are No., Name, WhatsApp/HP, Email, Instagram, Payment Status, Remarks. `No.` becomes the ticket code. Add, edit, delete one by one.
- **Send via WhatsApp (click-to-send)**: each participant gets a button that opens WhatsApp with the message and their ticket link filled in; the admin presses Send. A "send to next" button walks through everyone not yet sent. Sent status is tracked. People without a number get a copy-link button. No WhatsApp API or paid gateway needed.
- **Ticket page** `/t/<token>`: public, no login. Shows the QR, name, code, date, venue and event info, with a "save ticket image" button for offline use.
- **QR cards**: print-ready A4 PDF (9 per page), ZIP of PNGs, or single PNG. The QR is the ticket link, so printed and WhatsApp tickets are the same ticket.
- **Card design per event** (Settings → Desain kartu QR): upload a themed background (PNG/JPG/WebP, max 5 MB, ideally 1080 × 1350 px), then drag or slide the QR, name and code into place with a live preview. The design is used on the ticket page, PDF and PNGs. A size-guide PNG for designers can be downloaded from the same screen. The QR always gets its own white quiet zone so it scans on any background.
- **Scanner** `/events/<id>/scan`: live camera scanning (HTTPS required), manual code entry, sound and vibration. Green = checked in, yellow = already checked in or unpaid, red = invalid, deleted, or another event's ticket. Check-in is atomic in the database, so two phones can't admit the same ticket twice.
- **Attendance**: live counts, manual check-in / undo, CSV export.
- **Legacy tickets**: QR codes from the earlier static app (`YG1|YG-001|…`) are accepted by matching the code within the selected event.

## Setup

### 1. Supabase

1. Create a project at supabase.com.
2. SQL Editor → paste and run [`supabase/schema.sql`](supabase/schema.sql) (projects set up before card designs existed: run [`supabase/card-template.sql`](supabase/card-template.sql) once). It is safe to run again later. Every table and function is prefixed `checkin_`, so it can live in a project that already has other apps' tables (e.g. an existing `events` table).
3. Authentication → Sign In / Providers → **turn off "Allow new users to sign up"**.
4. Authentication → Users → **Add user** (email + password, tick *Auto Confirm User*). The login page accepts a plain username: `admin` signs in as `admin@pixeldew.xyz` (change the domain with `NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN`), so create the user with that email.
5. Make them admins (only admins can see or change data):

   ```sql
   insert into public.checkin_admins (user_id, email)
   select id, email from auth.users where email in ('you@example.com', 'crew@example.com');
   ```

### 2. Local

```bash
cp .env.example .env.local   # fill in URL + anon/publishable key
npm install
npm run dev
```

### 3. Vercel

Import the repo, add the same two environment variables, deploy. Optionally add a custom domain (e.g. `event.pixeldew.xyz`). Ticket links in WhatsApp messages use the domain the admin is on when sending, so send from the production domain.

## Security model

- All tables have RLS; only users in `public.checkin_admins` can read or write events and participants.
- The public ticket page reads through `checkin_get_ticket(token)`, which returns only that one ticket's display fields. Tokens are random UUIDs.
- Check-in goes through `checkin_check_in()`, which verifies the caller is an admin.
- Participant contact data stays in Supabase; nothing personal is committed to this repo.

## Project structure

```
app/
  (auth)/login/            sign in
  (dashboard)/page.tsx     event list + create
  (dashboard)/events/[id]/ event: participants & sending, QR cards, attendance, settings
  (dashboard)/events/[id]/scan/  scanner
  t/[token]/               public ticket page
components/                UI primitives and event tabs
hooks/useEventData.ts      event + participants with realtime updates
lib/                       supabase clients, CSV import, QR card rendering, helpers
proxy.ts                   session refresh + login redirect (Next 16 "proxy", formerly middleware)
supabase/schema.sql        tables, RLS, RPCs
public/legacy/             the original single-file app, kept for reference
```
