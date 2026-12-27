# Chakz Sales Tracker — Real Firebase Setup (free Spark only)

Project: **trakly-drav** · Domain after deploy: **trakly-drav.web.app**
Owner email: **dravi00n@gmail.com** · Cost: **RM0** — stay on the free
Spark plan, never add billing / a payment method.

This version is REAL: Firebase Auth login + Firestore data shared across
phones. There are no demo passwords and no localStorage sales data.
Until step 4 is done the site only shows a "Setup needed" screen.

## Console steps (owner, one time)

1. Open https://console.firebase.google.com/ and sign in with
   **dravi00n@gmail.com**. Open project **trakly-drav**.
   (If the project is not visible, you are in the wrong Google account.)
2. **Authentication**: Build → Authentication → Get started →
   Sign-in method → **Email/Password** → Enable → Save.
   Do not enable other providers.
3. **Firestore**: Build → Firestore Database → Create database →
   Production mode → location **asia-southeast1** (Singapore) → Enable.
   Then open the **Rules** tab, delete everything, paste the whole
   contents of `firestore.rules` from this repo, and Publish.
4. **Web app config**: Project settings (gear) → Your apps → Web (`</>`)
   → register app name `trakly` (no Hosting checkbox needed here) →
   copy the `firebaseConfig` values into `firebase-config.js`,
   replacing every `REPLACE_ME` (apiKey, messagingSenderId, appId).
   The apiKey is public web config, not a secret — protection is
   Auth + the Firestore rules. Never put a real password in code.
5. **First Admin (email verification required)**: open the website, tap
   "First time? Create the first Admin account", keep the owner email
   `dravi00n@gmail.com`, set your name and a strong password, and tap
   Create. The site creates the Auth user and sends a **verification
   email** — it does NOT create the Admin profile yet. Open that email,
   tap the verify link, then log in on the site with the owner email +
   password: only then is the Admin profile claimed. The rules require
   `email_verified == true` for the owner claim, so nobody can claim
   Admin with an unverified copy of the owner email; staff cannot sign
   themselves up at all.
   Already created the owner Auth user but never verified? Just log in
   with the owner email — the site shows "Verify your owner email" with
   **Resend verification email** and **I verified — check again**
   buttons. Verify, tap check again, and the profile is claimed.
   Alternative: create the user in Console → Authentication → Users,
   verify that email, then log in on the site — same claim flow.
6. **Create staff**: log in as Admin → Create account → full name,
   username (example `aisyah`), role Staff/Manager, temporary
   password. Give the username + temporary password to the person.
   They log in with the username and change the password themselves
   under "Change my password".
7. **Hosting deploy (free)**: Build → Hosting → Get started, then
   deploy this repo (firebase.json is already here):
   `firebase login`, `firebase use trakly-drav`,
   `firebase deploy --only hosting`.
   Live at https://trakly-drav.web.app . GitHub Pages
   (dravi0n.github.io/trakly) keeps working as the same site.

## How it works

- Roles in Firestore `users/{uid}`: name, username, role
  (staff/manager/admin), active. Inactive users are signed out.
- Staff/Manager username login maps to `username@trakly.local`
  inside Firebase Auth; Admin uses the real owner email.
- Entries in Firestore `entries`: date, staff, quantities
  (blank = Not entered, never silently 0), table, Google reviewer,
  review count, photo proof, status, reason, history.
- Google review is optional; if a review is added, photo proof is
  mandatory, and a photo without a reviewer name is blocked.
  Photo proof is compressed in the browser and stored inside the
  entry document (no Cloud Storage, so no billing risk). Very large
  screenshots are rejected with a clear message — crop and retry.
- Menu items + monthly targets live in `config/app`, Admin edits.
- Manager: missing entry list, WhatsApp Rekod Jualan report copy,
  CSV export, approve/reject with reason, full leaderboard.
  A Manager can never approve/reject their **own** entry (UI + rules);
  Admin decides those. Admin cannot demote/deactivate themself.
- Leaderboard counts **approved entries only**. The WhatsApp daily
  report intentionally keeps **pending + approved** (it is the daily
  record sent to the group before every entry is decided); rejected
  entries are excluded from both.
- Staff see only their own entries and their own target progress.
- No demo seed data is imported into the real database.

## Honest limits (free Spark, no backend functions)

- **Admin cannot change/reset another person's password** from the
  website. That needs Firebase Admin SDK / Cloud Functions (billing
  plan). Workaround: staff change their own password after login;
  if someone forgets it, Admin can deactivate the old account and
  create a new username account, or reset it in Firebase Console →
  Authentication → Users.
- First-Admin claim is locked to the **verified** owner email in the
  rules (`email_verified == true`), so registering the owner email
  address alone gains nothing without access to that inbox. Still,
  create and verify the Admin account soon after deploying; if someone
  registered the owner email first, log in is impossible for them to
  claim, and the owner can reset that Auth user's password in
  Firebase Console → Authentication → Users, then verify + claim.
- Firestore free quotas (reads/writes per day) are far above one
  restaurant's daily entries. Photo proof inside entry documents is
  the main size limit; compression keeps each entry well under the
  1 MB document limit.
- Deleting a user profile in Firestore does not delete their Auth
  login; deactivate instead. Full deletion is a Console task.

## Security notes

- `firestore.rules` denies everything by default: staff read/create
  only their own entries and cannot edit after submit; entry create is
  validated in rules (date format, staff name matches profile,
  quantities null or 0–10000 for known items, review/table/reason/
  history bounds, status must start pending); manager reads all and
  can only change status/reason/history, never on their own entry;
  admin manages users/config and can delete entries. Rules cannot
  iterate a map, so quantities for extra Admin-added menu items are
  validated in the UI but not each range-checked in rules.
- Deactivation or role change applies live: the site watches your own
  profile and signs you out / re-renders immediately.
- If creating a staff profile fails after the Auth login was made, the
  site deletes that login again so no orphan account is left.
- Never share the Admin password. Every staff member gets their
  own username — no shared staff password anymore.
- Sales data is private behind login; do not paste entries or
  screenshots with customer details into public places.
