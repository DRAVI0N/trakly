# Publish steps — Chakz Sales Tracker (all free)

Status 2026-12-27: GitHub connector cannot create repositories
(`POST /user/repos: 403 Resource not accessible by integration`, tried for
both `chakz` and `trakly`), so the repo must be created once
by DRAVI0N. Everything else is ready. Domain name NOT chosen yet.

## 1. Create the repo (owner, 1 minute)
GitHub app/browser -> New repository:
- Owner: DRAVI0N
- Name: trakly
- Public
- Do NOT add README/.gitignore/license (keep it empty)

Then tell Muse "repo ban gaya" — Muse pushes these files to main:
index.html, manifest.json, sw.js, icon.svg, README.md, V1_PLAN.md, firebase.json
(backup *.bak-* files are excluded).

## 2. GitHub Pages (instant free live URL)
Repo -> Settings -> Pages -> Build and deployment:
- Source: Deploy from a branch
- Branch: main, folder: / (root) -> Save
Live URL: https://dravi0n.github.io/trakly/

## 3. Short domain options (Firebase Hosting *.web.app, free Spark plan)
User rejected is-a.dev and the Malay name list; English track/sales style
names were checked 2026-12-27. HTTP 404 = no site serving, looks free,
but NOT a guarantee — only Firebase project creation confirms it, because
the project ID becomes the *.web.app name. Firebase project IDs need 6+
characters and must start with a letter.

Looks free (404), shortest first:
- salely.web.app (6)
- trakly-drav.web.app (6)
- soldly.web.app (6)
- tallyup.web.app (7)
- trackly.web.app (7)
- daytrack.web.app (8)
- trackday.web.app (8)
- saledaily.web.app (9)

Taken / invalid:
- stafftrack.web.app — live site "StaffTrack — Face Attendance"
- logly.web.app — 404 but 5 chars, below Firebase minimum, invalid

Earlier Malay options also checked 404 (unchosen): jualan, rekoda8,
rekodku, myrekod .web.app. rekod/a8trk/a8rekod invalid (too short or
digit first).

Owner steps after picking a name (needs his Google login; Muse must not
create the account):
1. console.firebase.google.com -> Add project -> project ID = chosen name.
2. Stay on the free Spark plan. Do not add billing.
3. Build -> Hosting -> Get started.
4. Deploy this repo folder with Firebase CLI:
   firebase login
   firebase use <chosen-name>
   firebase deploy --only hosting
   (`firebase.json` already points hosting at the repo root and ignores
   backups, README.md and V1_PLAN.md.)
5. Site live at https://<chosen-name>.web.app

## Demo warning
Demo mode only: demo passwords are in the code, data is per-browser
localStorage, DEMO banner stays. Real staff use needs a private backend
(real auth + database + photo storage) before real passwords/data.
