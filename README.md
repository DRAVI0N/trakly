# Chakz Sales Tracker — Website V1 (Demo Mode)

Daily sales tracker for Chakz Ayer 8. Built 2026-12-27 from `V1_PLAN.md`.
**Demo mode only — not real secure login.** Live demo (once Pages is on): https://dravi0n.github.io/trakly/
Short domain chosen by owner: trakly.web.app (Firebase Hosting, free Spark plan; final availability confirmed at Firebase project creation). Firebase Hosting free
Spark plan is the planned route; `firebase.json` is ready in this repo.

## How to open / test

Serve the folder locally (service worker needs http, not file://):

```bash
cd ~/workspace/projects/chakz-sales-tracker
python3 -m http.server 8765
```

Then open `http://localhost:8765/` in a browser.
Opening `index.html` directly also works for trying the screens,
but the PWA service worker will not register from `file://`.

## Demo logins (demo only — remove before real use)

| Role | How | Demo password |
|---|---|---|
| Staff | Pick own name (Aisyah / Amin / Fenny / Ka Aisyah) | `staff123` |
| Manager | Manager tab | `manager123` |
| Admin | Admin tab | `admin123` |

These passwords are visible in the page on purpose for the demo.
They are **not** real security. Never type a real password into this demo.

## What works in this demo

- Separate Staff / Manager / Admin login screens + logout. Inactive staff cannot log in.
- Staff adds entry: date, item quantities, table number, Google reviewer name,
  Google review photo proof upload with preview (compressed before saving).
  Blank quantity = "Not entered", never silently 0. Explicit 0 stays 0.
  Staff sees only own entries.
- Manager: all entries, approve / reject with reason, Missing Entry List
  (submitted vs not submitted for a date), WhatsApp daily report copy
  (Rekod Jualan format), CSV export.
- Admin: add staff, activate / deactivate staff, add menu item
  (appears in staff entry form), set monthly targets, delete any entry,
  plus manager tools and demo reset.
- Monthly leaderboard + target progress per staff
  (Tomahawk, Striploin, Google Reviews counted separately; rejected entries excluded).
- EN / Bahasa Melayu toggle for main labels. Light / dark follows the phone setting.
- PWA basics: `manifest.json` + `sw.js` caching the app shell + `icon.svg`.
- Bad input: negative / non-whole quantity rejected with a message,
  empty table saved as "-", oversized photo compressed or rejected with a message,
  all names rendered XSS-safe.

## Seed data

27 Dec 2026: Aisyah, Striploin 1, Table 10, Tomahawk **Not entered**
(it was blank in the WhatsApp record), Google review names
Amin / Fenny / Aisyah / Ka Aisyah (count 4), status pending.
Staff list: Aisyah, Amin, Fenny, Ka Aisyah.
Demo monthly targets (Admin can change): Tomahawk 20, Striploin 30, Reviews 20.

## Demo-only vs real

Demo-only now:
- Login checks happen in the browser with demo passwords.
- All data is in this browser's `localStorage` (`chakzTrackerV1`).
  Another phone/browser sees its own separate demo data.
- Photo proof is stored compressed in localStorage, so storage is limited.

Real use needs, before any staff rely on it:
1. A private backend (for example Supabase): real auth, database, photo storage.
2. Row-level rules: Staff see only own records, Manager all, Admin full.
3. Demo passwords and localStorage data path removed.
4. Final staff list, who is Manager/Admin, and real monthly targets.
5. Confirm whether the Google review names are credited staff or reviewer names.

Do not put this on the public FinalFiks site: sales records are private.
