# Our Christmas Wishlist

*A little something for everyone, wrapped in Christmas magic.*

A private wishlist site for a family or friend group (any number of people, tuned for ~9 to 13): an illustrated, crayon-style living room with a big Christmas tree and nine hanging name cards. Everyone keeps their own wishlist, browses the others', and reserves gifts, **without the person receiving the gift ever finding out who is buying what.**

Built with Next.js (React + TypeScript), Tailwind CSS, Supabase (PostgreSQL, Realtime, Storage) and hosted on Vercel.

---

## 1. How it works (architecture)

```
 phone / laptop                 Vercel (Next.js)                         Supabase
┌──────────────┐  PIN login   ┌────────────────────────┐  service key   ┌───────────────────────┐
│ browser      │ ───────────► │ server action          │ ─────────────► │ attempt_login()       │
│              │              │ checks PIN via database│  (login only)  │ bcrypt hash + lockout │
│              │ ◄─ cookie ── │ sets httpOnly cookie   │                └───────────────────────┘
│              │              │                        │  short-lived   ┌───────────────────────┐
│              │  pages/data  │ every read & write is  │  token for     │ PostgreSQL + RLS      │
│              │ ◄──────────► │ made AS the logged-in  │ ─────────────► │ decides what each     │
│              │              │ person (their token)   │  THAT person   │ person may see/change │
│              │  live updates│                        │                └───────────────────────┘
│              │ ◄────────────┼────────────────────────┼──────────────► Realtime (also RLS-filtered)
└──────────────┘              └────────────────────────┘
```

* **Login.** The person picks their name and types a 4-digit PIN. The server asks the database to check it. PINs are stored only as bcrypt hashes in a table that no browser can read. After a successful check the server sets a signed, `httpOnly` cookie (30 days; Log out clears it).
* **"Who is logged in" reaches the database.** Supabase's own login system isn't used, so the server signs a short-lived token for the logged-in person (their id as `sub`). The database's Row Level Security (RLS) reads that id through `auth.uid()`. Every read and write the app makes is made *as that person*, so the database itself enforces the rules. The powerful `service_role` key is used only for the PIN check, seeding and photo uploads, never for reading wishlists.
* **Real-time.** The browser connects to Supabase Realtime with a short-lived token for the same person. Realtime applies RLS to what it sends, so people only receive events they are allowed to see. When an event arrives the page simply re-reads its data (also through RLS).
* **Photos.** Uploads go through `/api/upload`, which checks the login, size (5 MB), and the real file type from the file's first bytes before storing it in the `wishlist-images` bucket. The browser also shrinks photos to 1200 px first so phone photos upload fast.
* **Link previews.** When you paste a product link the server tries to find a picture on that page (guarded against being tricked into reading internal addresses). Shops that block bots simply give no preview; it is never required.

### The privacy design (the important part)

| Table | Who can read it | What's in it |
|---|---|---|
| `item_status` | everyone, **including the wishlist owner** | item id + `available / reserved / purchased`. **No names.** |
| `reservations` | the reserver, and everyone **except the owner of that item** | who reserved/purchased, timestamps, history |
| `participant_secrets`, `login_attempts` | nobody (server only) | PIN hashes, login attempts |

* The owner's screen is built only from `item_status`. The `reservations` rows for their items are invisible to them. Not hidden by CSS: the database returns zero rows to them, over REST, over Realtime and over any query they could craft in their browser's developer tools.
* Nobody can write to `reservations` directly. The only way in is three database functions (`reserve_item`, `confirm_purchase`, `cancel_reservation`) that use the logged-in person's id from the token. Ids sent by the browser are never trusted.
* **No double booking.** `reserve_item` locks the item row, and a unique index allows only one live (reserved/purchased) record per item. If two people tap at the same moment, one wins and the other sees *"Sorry! Someone has just reserved this item."*
* Realtime detail: the `reservations` table must keep its default "replica identity" (don't change it to FULL), because Realtime doesn't apply RLS to the old-row part of DELETE events.

### Decisions I made that you should know about

1. **PIN hashes live in their own table** (`participant_secrets`) instead of a column on `participants`. Same data, but there's no way to accidentally expose it with a `select *`.
2. **A wish that someone has reserved or bought can't be deleted** by its owner (it can still be edited). Otherwise a wish could vanish from under someone who already reserved it, with nothing telling them. The owner sees the Remove button only on available wishes. If you'd rather allow deletion and tell the reserver, that's a small change.
3. **Login lock-out policy:** 5 wrong PINs for one person in 15 minutes locks that person's login until 15 minutes after the last wrong try; 20 wrong PINs from one internet address locks that address. A 4-digit PIN has only 10,000 possibilities, so this limit is what makes guessing impractical (5 tries per 15 minutes, per person). The trade-off: a prankster could lock someone out for 15 minutes. Anyone can reset this by re-running the seed script.
4. **Unique PINs.** The seed script insists each person has a different PIN, as the brief asked. (Login is by name + PIN, so uniqueness isn't needed for the lookup; it's just a sanity rule.)
5. **Real-time is "tell the page to re-read"** rather than patching data on the client. Simpler and impossible to get out of step with what the database allows.
6. **No administrator role** exists. Setup tasks (seeding, changing the date) are done by you in the Supabase dashboard or with the seed script.

---

## 2. Setting it up (about 30 minutes)

You need: a free [Supabase](https://supabase.com) account, a free [Vercel](https://vercel.com) account, a [GitHub](https://github.com) account, and [Node.js 20+](https://nodejs.org) on your computer.

### Step 1: Create the database

1. In Supabase: **New project** (pick a region near Indonesia, e.g. Singapore). Save the database password somewhere safe.
2. Open **SQL Editor → New query**. Paste the whole of `supabase/migrations/0001_schema.sql` and press **Run**. Then do the same with `supabase/migrations/0002_storage.sql`.
3. Check **Database → Replication/Publications** shows `wishlist_items`, `item_status`, `reservations` under `supabase_realtime` (the SQL adds them for you).

### Step 2: Collect your keys

In **Project Settings → API Keys** copy:

* the project URL → `NEXT_PUBLIC_SUPABASE_URL`
* the `anon` key (or the newer *publishable* key) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
* the `service_role` key (or the newer *secret* key) → `SUPABASE_SERVICE_ROLE_KEY` (**keep secret**)

#### Connecting the login to Supabase (the one fiddly step)

The server must sign the "who is logged in" token in a way your Supabase project trusts. Supabase's docs say tokens you sign yourself are accepted if they use the legacy JWT secret or a signing key you imported, and that self-signed tokens need a matching `kid` header ([JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys), [custom JWTs](https://supabase.com/docs/guides/auth/jwts)). Pick **one** option:

* **Option A (simplest):** In **Project Settings → JWT Keys**, find the legacy/shared JWT secret and put it in `SUPABASE_JWT_SECRET`. If the dashboard lists that key with an ID (kid), also set `SUPABASE_JWT_KID` to it.
* **Option B (works on any project):** run `npx supabase gen signing-key --algorithm ES256` to create a private key, import it in **JWT Keys** as a new standby key, rotate to it, then set `SUPABASE_JWT_PRIVATE_JWK` (the key on one line) and `SUPABASE_JWT_KID`. Because this app doesn't use Supabase's own login, rotating keys affects nothing else.

> **Please be aware:** I could not test this step against a live Supabase project, so it is the most likely place to need a tweak. Step 4's check script exists precisely to tell you whether it worked.

### Step 3: Configure and seed

```bash
npm install
cp .env.example .env.local          # then fill in the values from Step 2
openssl rand -base64 48             # paste the output as SESSION_SECRET in .env.local

cp participants.example.json participants.local.json
# edit participants.local.json: the names and a different 4-digit PIN for each, event name/date/time zone
npm run seed
```

`participants.local.json` is git-ignored. Delete it once seeded so the PINs aren't left on your computer. Running `npm run seed` again changes PINs/order and clears any lock-out.

### Step 4: Run it and check it

```bash
npm run dev                         # open http://localhost:3000
npm run check:supabase              # automatic safety check against your real project
```

`check:supabase` verifies, on your actual Supabase project, that the login token is accepted, that anonymous visitors get nothing, that Realtime works, and that **a wishlist owner receives the "reserved" status event but no reservation-identity event**. It creates one temporary wish and removes it again. All lines should say PASS.

### Step 5: Put it on the internet (Vercel)

1. Create a GitHub repository and push this folder (`.env.local` and `participants.local.json` are git-ignored, so your secrets stay off GitHub).
2. In Vercel: **Add New → Project →** import the repo. Framework is detected automatically.
3. Under **Environment Variables** add every variable from `.env.example` (the same values as `.env.local`). Mark the secret ones as *Sensitive*.
4. **Deploy.** Vercel gives you the website link to share with the group. Open it, log in as one of the nine, and run through the checklist in section 4.

### Day-to-day changes

| I want to… | Do this |
|---|---|
| Change the event date | Supabase → **Table Editor → `app_settings`** → edit `event_date` (format `2026-12-25`). The countdown updates immediately. Same table has `event_name` and `event_timezone` (default `Asia/Jakarta`). |
| Change someone's PIN or the order of the cards | Edit `participants.local.json`, run `npm run seed`. |
| Sign everyone out | Change `SESSION_SECRET` in Vercel and redeploy. |
| Add or rename someone | Add a line to `participants.local.json` and run `npm run seed` again (no code change). Or, without a computer: in the Supabase **SQL Editor** run `select public.admin_upsert_participant('Name', '1234', null);`. The tree re-arranges itself for up to 13 people (more appear as buttons under it). Renaming creates a new person, so rather change spelling before first use. |
| Remove someone | Supabase **Table Editor → `participants`** → delete the row (this also deletes their wishes and reservations). |

---

## 3. Project map

```
supabase/migrations/   0001_schema.sql (tables, RLS, privacy, atomic functions, PIN + lock-out)  0002_storage.sql
scripts/               seed-participants.mjs   check-supabase.mjs
src/proxy.ts           sends logged-out visitors to /login
src/lib/               session & token signing, Supabase clients, data queries, formatting (Rp150.000)
src/app/actions.ts     login / logout / wishlist save+delete / reserve+confirm+cancel (server side, validated)
src/app/api/           upload (photo), link-preview (product picture), realtime-token
src/components/scene/  the illustrated living room, tree, hanging cards, snow
src/components/        wishlist page, item form, dialogs, nav, realtime sync, toasts
tests/db/run.mjs       database security + concurrency tests (25)
tests/e2e/run.mjs      full browser test (see section 4, NOT yet run)
```

Design notes: crayon look = SVG filters (`CrayonDefs`) over hand-built shapes; ornaments are real links glued to the branches in "tree space" so they stay attached at any screen size. Animations (swinging cards, twinkling lights, snow, fire) switch off with the phone's *Reduce motion* setting, or with the **Calm mode** link at the bottom of the home page.

---

## 4. What was tested, and what was not

### Done and passing

**Database tests: 25 of 25 pass** (`npm run test:db`, runs the real migrations on a throwaway PostgreSQL):

* all 9 people log in with their own PIN; PINs are stored as bcrypt hashes; wrong PINs rejected; lock after 5 tries; 12 parallel guesses can't dodge the counter; one address guessing across people is locked at 20
* nobody but the owner can create/edit/delete a wishlist item; items can't be reassigned; bad links (`javascript:`), negative prices and empty names are refused
* reserve → others refused; owner can't reserve own item; cancel → available again; confirm → purchased and final; purchased can't be cancelled or re-reserved; one person can reserve many items
* **30 rounds × 8 people reserving the same item at once → exactly one winner every time**; confirm-vs-cancel race ends in one clean state
* **the wishlist owner sees the status but gets zero reservation rows** by any query (plain, filtered, joined, counted); other people see the reserver; the reserver sees their own
* nobody can write to reservations/status/participants/settings directly; anonymous access to every table and function is denied; PIN and attempt tables unreadable
* the Realtime setup is right (tables published, no identity in old-row payloads)

**Visual check** of the homepage (phone 390 px, tablet, desktop 1280 px), wishlist page (owner / other / reserver views), login screen: rendered in headless Chrome with sample data. The app also type-checks and builds for production without errors.

> While writing the tests I found and fixed a real hole: PostgreSQL gives `EXECUTE` on new functions to everyone by default, so a logged-out visitor could have called `reserve_item`. It is now locked down and covered by a test.

### Written but **not run**

* **`tests/e2e/run.mjs`**: a full headless-browser test (login, add wish, reserve from a second browser, privacy checks on page HTML, simultaneous-click race, phone-width overflow, upload checks) against the real app. It needs a PostgREST program to stand in for Supabase's data API, and I did not run it because that requires executing a downloaded binary. I deleted the one I had fetched. If you want it, install PostgREST yourself and run `POSTGREST_BIN=/path/to/postgrest npm run test:e2e`, or ask me to run it with your OK.

### Not tested at all (needs your real Supabase project)

* **Live Realtime** (scenarios 18 and 22 over the real network) and **real Storage uploads**. `npm run check:supabase` covers the Realtime privacy part.
* The Supabase **token hookup** (Step 2 above).
* Real devices (iPhone Safari, Android Chrome). Test on at least one phone before sharing the link.

### Your acceptance checklist, mapped

| # | Scenario | Status |
|---|---|---|
| 1–2 | Log in / wrong PIN | database-tested; UI shown; E2E written |
| 3–6 | Edit only own list, browse, add/edit/delete | database-tested; E2E written |
| 7–13 | Reserve, confirm, cancel, multiple | database-tested; E2E written |
| 14 | Simultaneous reservation | **database-tested (240 racing attempts)** |
| 15–17 | Privacy rules | **database-tested**; live check via `check:supabase` |
| 18 | Real-time on other screens | **needs your Supabase project** |
| 19 | Persistence | database-tested |
| 20 | Mobile + desktop | visually checked; real-phone test needed |
| 21 | Direct database requests can't bypass | **database-tested** |
| 22 | Realtime doesn't leak | configuration-tested; **`check:supabase` tests it live** |

**Please don't treat the project as finished until Step 4 and a real-phone try-out both pass.**

---

## 5. Troubleshooting

* **`check:supabase` says the token was rejected** → Step 2 "Connecting the login": wrong secret, or missing `SUPABASE_JWT_KID`.
* **Login page says "The tree isn't decorated yet"** → run `npm run seed`.
* **"Too many tries"** → wait 15 minutes, or re-run `npm run seed` to reset.
* **Photos won't upload** → confirm `0002_storage.sql` ran (bucket `wishlist-images` exists and is public).
* **Page doesn't update live** → the offline banner appears when the connection drops; check the three tables are in the `supabase_realtime` publication.
