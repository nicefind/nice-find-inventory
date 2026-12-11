# Nice Find — Inventory

A simple inventory app for **Nice Find**, a vintage collectables shop in Adelaide
selling on eBay, Facebook Marketplace and Depop.

Store photos and a master description for each item, track its cost, asking price,
sold price, profit and listing status on each platform, and copy a tailored
description for each platform — short with hashtags for Depop, detailed for eBay,
local pickup front and centre for Marketplace.

The landing screen is the **dashboard**: progress toward the **$50,000** goal
(about **$962/week**), sold this week vs that pace, sales by month, and the
next-up queues — needs photo, ready to list, stale (30+ days). Every metric
and queue is a button that jumps to the matching filtered stock list, and
stale / recently-sold items are listed as tables you can tap to open the item.
Other tabs: Stock, Photos, Social — and **Shoot**, the end-to-end shoot-to-list flow (see
[Shoot Flow](#shoot-flow)).

> **Important:** this app does **NOT** auto-post to Facebook Marketplace,
> Depop or Instagram. Copy the generated description into each platform
> yourself, then tick the listing status off here. For eBay there is a
> **Send to eBay (draft)** button instead: it creates a draft on eBay that
> stays unpublished until you tap **Publish on eBay**. See
> [eBay listing](#ebay-listing) below.

## How it works

- **With Supabase set up:** items and photos are stored in Supabase and sync
  across your phone and desktop.
- **Without Supabase:** the app still works in **local demo mode** — items are
  saved in your browser only (localStorage, photos as data URLs), with a banner
  saying so. Set up Supabase when you're ready to sync.

## 1) Create a free Supabase project

1. Go to https://supabase.com and sign up / sign in (free tier is fine).
2. Click **New project**, give it a name (e.g. `nice-find`), pick a region
   close to Australia (e.g. Sydney), set a database password and save it
   somewhere safe.
3. Wait a minute or two for the project to be created.

## 2) Create the table and photo bucket

1. In your Supabase project, open **SQL Editor** (left sidebar) > **New query**.
2. Open `supabase/schema.sql` from this project, copy the whole file, paste it
   into the SQL Editor and click **Run**. This creates the `items` table and
   the permissive policies for this single-user hobby app.
3. Still in Supabase, open **Storage** (left sidebar). If there is no bucket
   called `item-photos`, click **New bucket**, name it `item-photos`, tick
   **Public bucket**, and click **Create**. (The SQL in step 2 tries to create
   it too — if it worked, you'll already see it here.)
4. That's it — no other setup in Supabase is needed.

> Do not share the deployed URL publicly: the policies in `schema.sql` let
> anyone with the link read and edit the inventory. Keep the link to yourself.

## 3) Copy your Supabase URL + anon key into `.env.local`

1. In Supabase, go to **Settings** (bottom left) > **API**.
2. Copy the **Project URL** and the **anon / public key**.
3. In this project folder, copy `.env.example` to a new file called `.env.local`
   and paste the two values in:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key-here
   ```
   Never commit `.env.local`, and never use the `service_role` key here —
   only the anon key.

To try it locally first:
```bash
npm install
npm run dev
```
Then open http://localhost:3000

## 4) Deploy to Vercel

### Option A — from GitHub (recommended)

1. Push this folder to a GitHub repository.
2. Go to https://vercel.com, sign in, click **Add New… > Project**, and
   **Import** that repository.
3. Vercel should detect Next.js automatically. Before deploying, open
   **Environment Variables** and add the same two variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Click **Deploy**. Vercel will give you a URL like
   `https://nice-find-inventory.vercel.app`.

### Option B — with the Vercel CLI

```bash
npm install -g vercel
vercel
# follow the prompts, then add the env vars:
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel --prod
```

If you change the env vars later, redeploy in Vercel for them to take effect.

## Passcode gate (optional, recommended)

The app has a simple passcode lock. Set it in Vercel: **Settings >
Environment Variables**, add `APP_PASSCODE` with a code you choose, then
redeploy. After that, anyone opening the site sees a passcode screen first
and stays unlocked on that device for 30 days. Use **Lock app** in the
footer to lock it again on a shared device.

- If `APP_PASSCODE` is not set, the site stays open as before — a deploy
  can never lock you out by accident.
- To change the code, change the env var in Vercel and redeploy. Changing
  it logs everyone out, including you.
- Do not use your Supabase password as the passcode, and do not put a real
  code in `.env.example` or in the GitHub repo.

Honest limit: this locks the app's front door only. The Supabase anon key
is still in the client bundle, so someone who knows the Supabase project
URL + anon key could still reach the database directly. For true per-user
security, use Supabase Auth + RLS instead.

## Photo library (P1)

The **Photos** tab is a general photo pool for shoot days. Bulk-upload a
batch of photos there — they are stored in Supabase Storage under the
`library/` folder and listed in a `library_photos` table — then, when you
add or edit an item, tap **Pick from library** and choose the photos for it.
Photos already used on an item are marked **Used** (the tab also shows how
many are still unused). Photos are resized to a max of 1600px before upload
so a big shoot does not eat your 1 GB of free Supabase storage.

**One-time setup if you deployed before P1:** re-run `supabase/schema.sql`
in the Supabase SQL Editor (paste the whole file and Run — it is safe to
run twice; it only adds the `library_photos` table). Until you do, the
Photos tab will say the table is missing.

Item photos can also be reordered in the add/edit form (‹ › buttons, ★ to
make one the first/hero photo), and the item detail photo now shows the
whole image instead of cropping it. New category: **Watches & Jewellery**.
Saving an item with a $0 asking price now asks first, and the goal line
reads "target pace $962 / week".

## Shoot Flow

The **Shoot** tab is the end-to-end shoot-to-list workflow — the Photo
Library is just where photos live now. Seven stages, one screen each,
resumable at any point:

0. **Setup** — name the batch (e.g. "Tubs — Dec 2026"), shoot date, default
   pickup/postage. 1. **Upload** — bulk photos into the batch (and the
   library). Tip: shooting a bundle? Photograph the whole bundle together
   first, then each item consecutively — or add a one-line shoot note
   ("photos 12–18 are one bundle"). 2. **Group** — one group = one item.
   Split / merge / move photos; mark a photo as the **bundle shot**
   (anchor) and a group as a **bundle lot** (one price, one listing).
   Low-confidence groups are flagged **Needs your call** and are never
   silently assumed. 3. **Identify** — AI-suggested title/category/era with
   confidence + top-3 alternatives; human correction wins. Photo cleanup is
   a light + white-balance pass (1:1, 1600px) with before/after — not
   background removal; originals are always kept. 4. **Price** — sold comps
   table, suggested price + lowest-accept, fee-aware net per platform
   (uses the Pricing Workbench maths in `lib/pricing.ts`). 5. **Review** —
   grouping is checked FIRST, then one master description generates all
   four platform versions (eBay / Marketplace / Depop / Vinted) in one go.
   A readiness checklist gates approval; approving creates the item in
   Stock ("To list"). 6. **Publish / Export** — per-item × per-platform
   matrix. eBay is draft-then-publish (existing flow); Marketplace, Depop
   and Vinted get an export pack (cleaned photos in order + copy-paste
   text) because they have no listing API for individual sellers. No
   browser-bot auto-posting.

**Low touch + clear handover (the point of the flow):** your touch points
are shoot → upload → **Hand over to Nice Agent** → approve/correct in the
review queue → post. Before handover the app shows in plain language what
you still need to do (photos uploaded, grouping confirmed). After handover
the batch shows **Queued → In progress → Ready for your review → Done**,
each item shows its own status ("Nice Agent is identifying", "Waiting for
your review", "Needs your call"), and an activity timeline records what
was handed over, what Nice Agent did, and what is waiting on you.

**How Nice Agent works a batch:** hand the batch over in the app and tell
Nice Agent in chat — no copy/paste needed. Handing over writes
`status = "queued"` to Supabase, and Nice Agent reads the batch straight
from there. The "Copy batch for Muse" button on the waiting screen is
still there as a fallback, and Nice Agent returns a JSON block you paste
into "Import AI drafts" — suggestions land with an AI badge and
confidence, and anything you edited by hand is never overwritten. There
is no live model call from the app itself, and no auto-notification,
cron or webhook: pickup happens when you say "batch is in" in chat, or
when Nice Agent checks Supabase on request.

**Where a handed-over batch lives (for Nice Agent):** Supabase project
`imfevpschesjclannqzp`, tables `shoot_batches` and `shoot_items`
(`supabase/schema.sql`). The queue is every row with
`status = 'queued'`:

```sql
select id, name, shoot_date, photo_ids, log, handed_over_at
from shoot_batches where status = 'queued' order by handed_over_at;
select * from shoot_items where batch_id = '<batch id>' order by created_at;
```

Via the REST API: `GET /rest/v1/shoot_batches?select=*&status=eq.queued`
and `GET /rest/v1/shoot_items?select=*&batch_id=eq.<batch id>`. Each
item's photos are the `library_photos` rows whose `id` is in the item's
`photo_ids` (in order, hero first); the public URL is
`https://imfevpschesjclannqzp.supabase.co/storage/v1/object/public/item-photos/<path>`,
with `path` like `shoot/<batchId>/<file>.jpg`. The batch's activity
timeline is the batch row's `log` array, and `groups_confirmed`,
`group_confidence` / `group_unsure`, the `ai` object (suggestion +
confidence + alternatives + `humanEdited`) and `copy_edited` say what
still needs a human call. Writing back is the same two tables
(`status = 'in-progress'` / `'ready'`, per-item `ai`, `price`, `comps`,
`master_description`) — the app picks the changes up on reload, and
"Import AI drafts" remains the in-app path for drafts.

Shoot batches/items are stored in Supabase (`shoot_batches` /
`shoot_items`) whenever Supabase is configured; localStorage is only
the fallback when it is not (same pattern as demo-mode items). Batches
created on a device before this move are uploaded once, keyed by id,
the first time that device loads the Shoot tab with Supabase available,
and the local keys are then cleared — so a batch handed over on a phone
appears in Supabase as soon as the app is next opened on that phone
after this ships.

## eBay listing

The item detail page has an **eBay** tab with a **Send to eBay (draft)**
button. It creates the item and a draft offer on eBay — the draft stays
**unpublished**, so buyers cannot see it. The tab shows the offer ID and
what eBay would charge, and only the **Publish on eBay** button makes the
listing live. Nothing is ever published without you tapping that button.

**v1 is sandbox only.** The sandbox is eBay's pretend marketplace for
testing — drafts and publishes there are not real listings and cost
nothing. Production stays off until you say so.

### What you do, in order

1. **Register for the eBay Developers Program** (free) at
   https://developer.ebay.com — sign in with the eBay account you sell
   from, accept the API License Agreement, and wait for eBay to approve
   the account (about 1 business day). You cannot create keys before
   that. This is the one part eBay insists a person does.
2. **Create a sandbox keyset.** In the Developer Portal, open
   **Application Keysets** and create a **Sandbox** keyset. Copy the
   **App ID (Client ID)** and **Cert ID (Client Secret)**.
3. **Create a RuName.** In the same keyset, open **User Tokens** and
   create a RuName. Set its Auth Accepted URL to
   `https://nice-find-inventory.vercel.app/api/ebay/callback` — that is
   the page eBay sends you back to after you sign in.
4. **Set the Vercel env vars** (same place as the Supabase vars):
   `EBAY_ENVIRONMENT=sandbox`, `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`,
   `EBAY_RU_NAME`, `EBAY_MARKETPLACE_ID=EBAY_AU`. Redeploy after adding
   them.
5. **Connect in the app.** Open any item, go to the **eBay** tab, and tap
   **Connect eBay**. Sign in on eBay's page. The app then shows you a
   refresh token **once** — copy it and save it in Vercel as
   `EBAY_REFRESH_TOKEN`, then redeploy. (If you lose it, just connect
   again — nothing is stored in the app, the repo or Supabase.)
6. **Create your business policies in eBay Seller Hub** (Seller Hub >
   Account > Business Policies): one Shipping, one Payment and one Return
   policy. eBay will not take a listing without them. Paste their IDs as
   `EBAY_FULFILLMENT_POLICY_ID`, `EBAY_PAYMENT_POLICY_ID` and
   `EBAY_RETURN_POLICY_ID` in Vercel and redeploy.
7. **Send a draft.** Open an item with an asking price and at least one
   photo, go to the **eBay** tab, and tap **Send to eBay (draft)**. Check
   the offer and the fees it shows. When you are happy, tap
   **Publish on eBay** — that is the only step that makes it live.
   (In the sandbox the "live" listing is on the sandbox site, not real
   eBay.)

Notes:

- **Category:** the app asks eBay to suggest a category from the item's
  title. If it cannot, or the suggestion is wrong, set
  `EBAY_CATEGORY_ID` in Vercel to the eBay category number.
- **Item location:** the app creates an inventory location called
  "Adelaide" on eBay the first time you send a draft (or set
  `EBAY_LOCATION_KEY` to use a different one). Its address is a
  placeholder — change it in Seller Hub if you want the exact address
  shown.
- **Condition:** the app maps your item's condition text to eBay's
  condition (New / Used – Excellent / Very Good / Good / Acceptable /
  For parts). Check it in the draft before publishing.
- **Photos:** only photos with a web link (Supabase public URLs) are
  sent to eBay.
- **Production:** a production keyset stays switched off until you deal
  with eBay's account-deletion notification step — either subscribe with
  an HTTPS endpoint, or apply for an exemption because the app stores no
  eBay user data. Do not enable production until you have said so
  explicitly; the app defaults to sandbox and the code is written
  sandbox-first.
- **Connect gotcha (found 11 Dec 2026):** the OAuth authorize URL must
  separate scopes with `%20`, never `+`. `URLSearchParams` encodes spaces
  as `+`, and eBay's sign-in silently redirects back to the callback with
  no code and no state when scopes are `+`-separated — consent looks like
  it worked, then the app reports a mismatch. `buildAuthUrl` in
  `lib/ebay.ts` builds the query string by hand for this reason; do not
  "simplify" it back to `URLSearchParams`. Sandbox connect was verified
  working end to end on 11 Dec 2026, with the refresh token saved in
  Vercel as `EBAY_REFRESH_TOKEN`.
- **Business policies (11 Dec 2026):** Mitch's real account is not opted
  in to Business Policies — its settings live per listing (calculated
  AusPost Parcel Post, buyer pays, 1 business day handling, Mile End SA
  5031, free local pickup, Click & Collect, Australia only, no immediate
  payment, no returns). Matching policies were created on the sandbox
  test account (US sandbox substitutions: USPS Ground Advantage, ZIP
  90210) and their IDs saved in Vercel as
  `EBAY_FULFILLMENT_POLICY_ID`, `EBAY_PAYMENT_POLICY_ID` and
  `EBAY_RETURN_POLICY_ID`. Before production, the real account either
  opts in to Business Policies or the app creates policies via the
  Account API — Mitch's call.

## 5) Add your first item

1. Open your deployed site and click **+ Add item**.
2. Add a title, photos, master description, category, era/brand, condition,
   cost paid, asking price, source and pickup location.
3. Click **Add item**. It is saved to Supabase and will appear on your phone
   and desktop.
4. Open the item's **eBay / Facebook Marketplace / Depop** section, click
   **Copy … description**, paste it into that platform's listing, then set the
   platform status to **Listed** and paste in the listing URL.
5. When it sells, edit the item, set the overall status to **Sold**, and enter
   the sold price and sold date — the dashboard profit and $50,000 progress
   update automatically.

### Try it with samples first

If the inventory is empty, there is a **Load 2 sample items** button. It adds
the Ice-Busters 1985 Lanard sno-cone maker ($20, Modbury Heights) and the
5 vintage Coca-Cola Yo Yos ($25) as **Watching** items. They are clearly marked
**Sample** and you can delete them at any time.

## Public storefront (`/shop`)

The public-facing Nice Find site lives in the same repo, under `/shop` —
it is a showcase, not a shop with a checkout. It shows the listings and
links out to eBay / Facebook Marketplace / Depop to buy. No cart, no
payment, nothing sold on this site.

- Routes: `/shop` (simple hero + one scrolling feed of everything, with
  search and category / era / platform filters tucked behind a Filter
  button), `/shop/[slug]` (item detail), `/shop/about` (how buying works).
  `/shop/all` redirects to `/shop`. The shop is light mode only — no
  dark/light toggle on shop routes; the private dashboard keeps its own.
- Data: `lib/public-listings.ts` is the catalogue — today it is 10 test
  products for eBay/Depop (marked `test: true`, TEST badge, real platform
  search links, no photos) plus two coming-soon items. The six Dec 2026
  Marketplace listings are still in the file with their real Supabase
  photo URLs, but marked `active: false` — the shop is for items you can
  buy online only, so Marketplace pickup-only items stay hidden until
  Mitch says otherwise. It exposes only public fields: no cost, no
  supplier, nothing private.
- eBay swap: `lib/ebay-public.ts` has `fetchEbayListings()` ready — Browse
  API search by seller username, server-side, read-only app token, cached
  for an hour. Once the eBay developer account is approved, set
  `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` and `EBAY_SELLER_USERNAME`
  (production keyset) and swap the body of `getPublicListings()` to merge
  it with the Marketplace/Depop rows. The pages don't change.
- Photos: listings render `photos[0]` when present. The six hidden
  Marketplace records carry their real Supabase photo URLs in the file;
  the test products have no photos yet, so their cards show an honest
  "Photo coming soon" tile — no fake or generated images. Wire real
  Supabase photo URLs (or eBay image URLs) into `photos` and the real
  photos appear.
- Gate: `/shop` and the logo file are exempt in `middleware.ts`. The
  private app (`/`, `/login`, all `/api/*`) stays behind the passcode.

## Export / backup

Click **Export CSV** at any time to download all items as a spreadsheet
(`nice-find-inventory.csv`) — a handy backup, and useful for working out
totals outside the app.

## Tech

Next.js (App Router) + TypeScript + React, styled with Tailwind CSS v4 and
[shadcn/ui](https://ui.shadcn.com/) components (Card, Button, Badge, Input,
Tabs, Dialog, Select, Accordion, Progress, Skeleton, sonner toasts and more),
plus `next-themes` for the dark/light mode switch in the header (system
preference by default, choice persisted). The brand colour is red `#e4020b`,
set as the shadcn primary in `app/globals.css`. Data lives in Supabase via
`@supabase/supabase-js`; eBay listing drafts go through the official eBay Sell
APIs in `app/api/ebay/*`. No other back-end.
