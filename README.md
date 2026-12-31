# Partner Ledger

A simple, polished web app for running a **partner** (rotating savings circle):
track members and their hands, tick off monthly payments, see what's in the
pot, and record each draw with the banker's fee.

Built with **React + Vite + TypeScript + Tailwind**, backed by **Supabase**
(Postgres, auth, realtime). Only the banker (and any co-bankers) sign in —
members don't need accounts.

## How the money works

| Setting | Meaning |
| --- | --- |
| **Hand** | What one hand pays each month (e.g. J$10,000). Members can throw several hands, or a **half hand**. |
| **Length** | Months the cycle runs. Usually equals the number of hands; you can change it. |
| **Banker fee** | Taken out of each draw — a flat J$ amount or a % of the draw. |

- Each hand pays **hand × length** over the cycle and draws once.
- A draw is worth **hand × length** (gross). The member receives that **minus the fee**.
- A member with 2 hands pays double each month and draws twice.
- **Months with no draw** (partner settings): everyone still pays, nobody
  draws, and the draws are spread over the other months. A draw stays
  **hand × length**, so put the gap early (month 1 is the usual one): a gap
  late in the cycle means early draws are bigger than the pot. The app warns
  when that happens.
- A **half hand** pays half and gets half a draw. Two half hands share one draw
  slot (same month, each gets half, each pays half the fee). Hands go in steps
  of ½: ½, 1, 1½, 2…
- Draw slots are spaced by running weight: the slot that brings the total to
  *W* half-hands (out of *H*) draws in month ⌈*W*·*T*/*H*⌉. When months = hands
  that's one draw a month; otherwise draws are spaced so collections always
  cover them (as long as everyone pays).
- **In the pot** = everything collected − every draw and refund paid out (gross).
  **Should be** = what the pot would hold if nobody were behind.
- The pot **month by month** counts each payment and draw in the month it was
  for, not the day it was typed in. Money already in for later months counts in
  the current one.
- **Paying for several months at once** under one month settles the others too:
  what's over the top of a month fills their other months, oldest gap first.
- **At risk** = for each member who has drawn: what they drew (gross) minus what
  they've paid in. That's what the group loses if they stop paying now. Flagged
  red when they're also behind.

All of this lives in [`src/lib/calc.ts`](src/lib/calc.ts) as pure functions, with
tests in `calc.test.ts` (`npm test`).

## Features

- **Home** — the one thing most worth doing now across every partner, then the
  draws to pay, who's behind, cash in hand, money at risk and your fees.
- **Today** — a partner's opening page: the months as rings, a card with what to
  do now (pay a draw, collect, start the next round), the pot, and the pot month
  by month: what happened, then what's expected if everyone pays.
- **Calendar** — the cycle as a calendar of months, shaded by how much is in and
  marked where someone draws. The picked month's checklist is underneath.
  **Everyone** shows members against months: paid, part paid, due, missed.
  Tick someone as paid in one tap (with
  **Undo** and a WhatsApp **receipt** on the confirmation), *Mark all paid*,
  or drag a slider to
  record part payments with method (cash / bank transfer / Lynk / other),
  reference, date and note. Each row shows earlier months still owed. One-tap
  WhatsApp nudge for anyone unpaid.
- **Members** — whole or half hands, behind/ahead, draw months, and what they've
  paid in against what they've drawn as two bars on one scale, with an
  **at-risk** amount once they've drawn more than they've paid.
- **Record** — the round plus button: a payment from anyone (it opens on the
  month they owe), a draw, a cash count or a new member.
- **Draws** — the full schedule, with shared half-hand slots. *Reorder* turns on
  arrows to swap neighbours; tap a name there to **move a draw to any open
  position**, or *Draw lots* to shuffle the unpaid ones. *Pay out* records a
  payout (fee pre-filled). If the
  member is behind you're warned and can **take the arrears out of the draw**
  — the draw and the arrears are saved together, in one transaction.
- **No deleting money** — payments and payouts are *voided* with a reason, not
  deleted, and amounts can't be edited. Every change lands in an **audit log**
  (*History*) written by the database, with who did it and when.
  Voiding a payout also voids any arrears that were taken out of it.
- **Reminders & statements** — *Remind* steps through everyone behind with a
  pre-written WhatsApp message (`wa.me` link; Jamaican numbers normalised to
  1-876). Every reminder is logged ("last reminded 3 days ago"). Each member
  has a printable statement (Print / Save as PDF). Add **how members pay you**
  (Lynk handle, bank account) in partner settings and it appears on their
  statement and in reminders.
- **Cash count** — count the box, enter it, and see straight away whether
  it's over or short of what the ledger says. Every count is kept.
- **Member links** — each member gets a private read-only link
  (`#/s/<token>`, no sign-in) showing only their own payments and draws.
  Optionally also the full draw order with names (partner setting). Links can
  be reset.
- **Replace a member mid-cycle** — *buy-out* (new person takes over the hand,
  payments and draws carry over) or *refund from pot* (old member refunded, new
  member starts from month 1). The old member's record stays under "Left".
- **Export & backup** — per-partner CSVs (transactions, members) and a full JSON
  backup of everything, including the audit log.
- **Installable & offline** — a PWA: add it to your home screen. Offline it
  opens with the last data loaded on that phone, and **payments, payouts,
  voids and cash counts are saved on the phone and sync when the signal is
  back** (the banner shows how many are waiting). Settings, members and the
  draw order still need a connection.
- **Can't record twice** — every payment gets its id on the phone and the
  server ignores ids it already has, so a double tap or a retry on a bad
  connection records it once.
- **Next round** — when a cycle ends, start the next one with the same
  members and settings in one step.
- **Account** — tap your disc (top right) for the look (light, dark, or Auto to follow the phone), to add or
  remove co-bankers by email, and to sign out.
- **Several partners** side by side, each with its own settings.
- **Realtime sync** between bankers' devices.

## Setup

### 1. Database

Run the migrations in order in the Supabase SQL editor (or `supabase db push`):

1. [`20261002000000_partner_ledger.sql`](supabase/migrations/20261002000000_partner_ledger.sql) — tables + RLS.
2. [`20261003000000_ledger_v2.sql`](supabase/migrations/20261003000000_ledger_v2.sql) — half hands,
   payment methods, voiding + audit log, member replacement, statement links.
   Safe to run on existing data and safe to re-run.
3. [`20261006000000_ledger_v3.sql`](supabase/migrations/20261006000000_ledger_v3.sql) — retry-safe
   payouts (`record_payout`), cash counts, the reminder log, starting the next
   round, managing bankers in the app, and payment details on statements.
   Safe to re-run.
4. [`20261022000000_ledger_v4.sql`](supabase/migrations/20261022000000_ledger_v4.sql) — months with
   no draw (also on statement links and copied to the next round). Safe to re-run.
5. [`20261224000000_ledger_v5.sql`](supabase/migrations/20261224000000_ledger_v5.sql) — refuses a
   draw that is already recorded, so two bankers who were both offline can't pay
   the same one twice. The first to sync is kept. Needs no app update. Finishes by
   listing any draws already recorded twice (no rows = none). Safe to re-run.

> **Run each migration before deploying the app version that needs it.**
> The app from v3 on records draws through `record_payout`; on a database
> without it, payouts are refused (and say so).

They're additive — they don't touch the old `cake_items` / `orders` tables.

> The v2 migration exposes one function to signed-out visitors:
> `member_statement(token)`, which returns a single member's own record for the
> statement link. Everything else stays banker-only.

### 2. Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

### 3. Become the banker

Create an account (invite code from `VITE_SIGNUP_INVITE_CODE`), then click
**Claim banker access**. Only the first person can claim it. Every other
account sees "Waiting for access" and can read nothing — enforced by Row Level
Security, not by the UI.

To add a co-banker after they've signed up, tap your initials (top right) →
**Add a co-banker**. Or, in the SQL editor:

```sql
insert into public.app_admins (user_id)
select id from auth.users where email = 'cobanker@example.com';
```

> Tip: once the bankers' accounts exist, turn off sign-ups in
> **Supabase → Authentication → Sign In / Providers** for belt-and-braces.

## Scripts

```bash
npm run dev       # local dev server
npm test          # unit tests for the partner maths
npm run build     # type-check + production build to dist/
```

## Deploy

Pushing to `main` builds and deploys to GitHub Pages via
`.github/workflows/deploy.yml`. Override the `VITE_*` values with repository
Variables if needed.

## Project layout

```
src/
  lib/          calc.ts (all money maths), format.ts, types.ts, supabase.ts,
                whatsapp.ts, csv.ts, cache.ts (offline copy), outbox.ts
                (queued, retry-safe writes), ledgerWrites.ts, rounds.ts,
                supabaseStubs.ts (keeps unused Supabase Storage/Functions
                out of the bundle; see vite.config.ts)
                now.ts (the words on the "now" card)
  hooks/        useLiveTable (realtime), usePartnerData, useAdmin, useHashRoute
  components/
    AuthScreen, AccessGate, Header, Logo, PublicStatement, OfflineBanner,
    BankersModal
    partner/    PartnerList (home), PartnerView (tabs and sheets), TabBar,
                TodayTab (NowCard, MonthStrip, PotChart), PaymentsTab
                (CycleCalendar, PaymentGrid), DrawsTab, MembersTab,
                RecordModal, PartnerForm, MemberModal, ContributionModal,
                PayoutModal, StatementView/Modal, ReplaceMemberModal,
                RemindModal, HistoryModal, ExportModal, VoidDialog,
                CashCountModal, NextRoundModal
    ui/         Button, Input, Modal, Confirm, Toast, Badge, Note (the one
                callout style), CycleRing, DateTile, Tick, Icon, …
supabase/migrations/   schema + RLS
```

## Credits

A few motions are adapted from transitions.dev, affectUI and UI Arc, all free to
use. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
