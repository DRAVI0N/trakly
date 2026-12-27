# Chakz Sales Tracker — V1 Plan

Status: Design and function demo approved in chat on 2026-12-27. Real website not built or published yet.
Private tracker only. Do not put sales data on the public FinalFiks site.

## Source example
WhatsApp screenshot, 27 Dec 2026, Chakz Ayer 8:
- Tomahawk: blank (unknown, not confirmed zero)
- Striploin: 1, Aisyah, Table 10
- Google review names: Amin, Fenny, Aisyah, Ka Aisyah (1)
- Review photo example: faridah ms, 5 stars, staff Aisah mentioned

## Roles
- Staff: own login, add own entry, own daily/monthly record. Cannot edit other staff.
- Manager: all staff daily/monthly record, approve/reject with reason, correct entries, leaderboard, WhatsApp report, export.
- Admin: create/disable Staff and Manager accounts, menu items, targets, settings, edit/delete any entry, full export.
- Staff do not self-signup. Admin creates accounts.

## V1 functions locked by user
1. Staff entry: date, staff, Tomahawk qty, Striploin qty, table number, Google review.
   Blank quantity must stay "Not entered"; 0 only when staff confirms 0.
2. Google Review Photo Proof: review is optional; if a review is added, photo proof is mandatory (entry cannot save without it). Photo without reviewer name is also blocked. Manager verifies before approval.
3. Monthly Leaderboard + Target: separate Tomahawk, Striploin and Google Review counts per staff.
4. Missing Entry List: Manager sees who submitted today and who has not.
5. WhatsApp Report: one-tap copy/share of the daily Rekod Jualan format.
6. Manager approve/reject with reason and correction history.
7. Monthly Excel/PDF export.
8. Admin can add menu items beyond Tomahawk/Striploin.
9. Installable phone web app (PWA), English/Malay language.

## Not in V1
- In-app chat
- Customer personal data
- Live location

## Technical requirement
Real login needs a private backend/database with role-based access.
Static GitHub Pages alone is not enough: passwords would be fake and sales data could be public.
Planned route: static frontend + free hosted auth/database/storage (for example Supabase),
with row-level rules so Staff see only their own records.
No account has been created yet. Do not ask for passwords in chat.

## Still needed before real build
- Final staff list and who is Manager/Admin
- Monthly targets per item/review
- Whether Google review names in the example are credited staff or reviewer names
- Backend account setup approval
