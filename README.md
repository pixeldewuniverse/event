# Event Check-in

Static web apps for event QR tickets and check-in scanning. No build step, no backend: each event is a single `index.html`.

## Events

| Folder | Event | Date |
| --- | --- | --- |
| [`morning-flow-yoga/`](morning-flow-yoga/) | Morning Flow Yoga, Christmas Market ASHTA | 13 Dec 2026 |

## What each app does

- **Peserta**: paste names or import a CSV/Excel export. A header row with `Name`/`Nama` is detected anywhere in the first rows; `No.` becomes the ticket ID (`YG-001`), and `Payment Status` / `Remarks` are kept.
- **Kartu QR**: renders one e-ticket per participant. Download each as PNG, all as ZIP, or a print-ready A4 PDF (9 per page).
- **Scan**: live camera scanning (needs HTTPS), photo-based fallback, or manual ID entry. Green = checked in, yellow = already checked in or unpaid, red = invalid/foreign QR.
- **Kehadiran**: attendance list with CSV export.
- **Pengaturan**: event details, security code, and a setup QR to configure crew phones.

## How validation works

Each QR holds `YG1|<id>|<name>|<signature>`. The signature is a hash of the event's security code + ID + name, so a scanner can validate a ticket without the participant list and rejects edited QRs or tickets from another event. The default code for Morning Flow Yoga is set in `morning-flow-yoga/index.html` (`secret`); change it there before issuing tickets for a new event.

This is light anti-tamper protection, not cryptographic security: the code is visible in the page source.

## Data

Participants and attendance are stored in each browser's `localStorage`. Nothing is sent to a server. With several scanner phones, export the CSV from each one after the event. Do not commit participant lists (phone numbers, emails) to this repo.

## Deploy

Any static host with HTTPS works (camera access requires HTTPS):

- **GitHub Pages**: Settings → Pages → Deploy from branch `main`, folder `/ (root)`. The app is then at `https://<user>.github.io/event/morning-flow-yoga/`.
- **Vercel / Netlify**: import the repo, framework "Other", no build command, output directory `.`.

## New event

Copy `morning-flow-yoga/` to a new folder, update the defaults in the `let S={cfg:{...}}` line (name, date, venue, secret), change `KEY` to a new storage key, and add a link in the root `index.html`.
