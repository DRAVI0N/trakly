# Trakly — Chakz Sales Tracker

Daily sales record for Chakz Ayer 8: Staff add entries, Manager approves,
Admin manages accounts, menu items and targets.

- Live (GitHub Pages): https://dravi0n.github.io/trakly/
- Domain: https://trakly-drav.web.app (Firebase Hosting, free Spark plan)
- Repo: https://github.com/DRAVI0N/trakly

## Real version

This is the real Firebase version. There is no demo login and no demo data.

- Firebase Auth (Email/Password) + Cloud Firestore, free Spark plan only.
- Admin logs in with a real email. Staff and Manager log in with a username
  and password created by Admin.
- Entries, photo proof, leaderboard, missing entry list and WhatsApp report
  all use the shared Firestore database, so every phone sees the same data.
- Google review is optional. If a review is added, photo proof is mandatory.
- Blank quantity stays "Not entered". Type 0 only if it is really zero.

Setup, security rules and honest limits: see `REAL_SETUP.md`.
Firestore security rules: `firestore.rules`.
Firebase web config: `firebase-config.js` (public web config; the security
rules are the protection, never put real passwords in code).

## Local check

```bash
cd ~/workspace/projects/chakz-sales-tracker
python3 -m http.server 8765
```

Open http://localhost:8765/ — with a filled `firebase-config.js` it connects
to the live Firebase project; with placeholder config it shows a setup screen.
