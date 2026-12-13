-- Nice Find inventory — Supabase schema
-- Run this whole file in the Supabase Dashboard: SQL Editor > New query > paste > Run.
-- Then create the photo bucket (see the storage section at the bottom).
-- WARNING: the policies below let anyone with the anon key read/write this
-- table. That is fine for a single-user hobby app, but do NOT share the
-- deployed URL publicly, and do NOT put the service_role key in the app.

create extension if not exists "pgcrypto";

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  description text not null default '',
  category text not null default 'Other Vintage',
  era_brand text not null default '',
  condition text not null default '',
  completeness text not null default '',
  cost numeric not null default 0,
  asking_price numeric not null default 0,
  sold_price numeric not null default 0,
  postage numeric not null default 0,
  fees numeric not null default 0,
  source text not null default '',
  date_bought date,
  pickup_location text not null default '',
  status text not null default 'To photograph',
  created_at timestamptz not null default now(),
  sold_date date,
  price_notes text not null default '',
  platforms jsonb not null default '{"eBay":{"status":"Draft","listedDate":"","url":""},"Marketplace":{"status":"Draft","listedDate":"","url":""},"Depop":{"status":"Draft","listedDate":"","url":""}}'::jsonb,
  photos text[] not null default '{}',
  is_sample boolean not null default false
);

-- Row Level Security: permissive anon policies for a single-user hobby app.
alter table public.items enable row level security;

drop policy if exists "Allow all for anon" on public.items;
create policy "Allow all for anon"
  on public.items
  for all
  to anon
  using (true)
  with check (true);

-- Explicit Data API grants (Supabase no longer exposes new tables to the
-- Data API by default on projects created after mid-2026). Without these,
-- supabase-js cannot see the table even with the RLS policy above.
grant select, insert, update, delete on public.items to anon;
grant select, insert, update, delete on public.items to authenticated;
grant all on public.items to service_role;

-- Photo storage bucket.
-- SQL alone cannot reliably create a bucket in every Supabase project, so do
-- this in the Dashboard if the insert below does not work:
--   Storage > New bucket > name: item-photos > tick "Public bucket" > Create.
insert into storage.buckets (id, name, public)
values ('item-photos', 'item-photos', true)
on conflict (id) do nothing;

-- Photo library (P1, Nov 2026): bulk-uploaded photos that live in a general
-- folder and are picked into items later. Library photos are stored in the
-- same item-photos bucket under the "library/" prefix; this table is the
-- list the app shows. Re-run this whole file to add the table to an
-- existing project — it is safe to run twice.
create table if not exists public.library_photos (
  id uuid primary key default gen_random_uuid(),
  url text not null default '',
  path text not null default '',
  created_at timestamptz not null default now()
);

alter table public.library_photos enable row level security;

drop policy if exists "Allow all for anon" on public.library_photos;
create policy "Allow all for anon"
  on public.library_photos
  for all
  to anon
  using (true)
  with check (true);

grant select, insert, update, delete on public.library_photos to anon;
grant select, insert, update, delete on public.library_photos to authenticated;
grant all on public.library_photos to service_role;

-- Social posts (Nov 2026): Instagram posts planned and drafted in the app,
-- linked to an item. Planning only — the app never auto-posts to Instagram.
-- Re-run this whole file to add the table to an existing project; it is
-- safe to run twice.
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  item_id text not null default '',
  item_title text not null default '',
  photo_url text not null default '',
  caption text not null default '',
  hashtags text not null default '',
  status text not null default 'Idea',
  scheduled_date date,
  created_at timestamptz not null default now()
);

alter table public.social_posts enable row level security;

drop policy if exists "Allow all for anon" on public.social_posts;
create policy "Allow all for anon"
  on public.social_posts
  for all
  to anon
  using (true)
  with check (true);

grant select, insert, update, delete on public.social_posts to anon;
grant select, insert, update, delete on public.social_posts to authenticated;
grant all on public.social_posts to service_role;

-- eBay drafts (Dec 2026): the eBay offer ID and draft status for an item.
-- The draft flow writes these; the app shows the draft and the Publish
-- button from them. Safe to run twice.
alter table public.items
  add column if not exists ebay_offer_id text not null default '',
  add column if not exists ebay_draft_status text not null default '';

-- Shoot Flow (Dec 2026): batches and shoot items. The app persists these
-- in Supabase (shoot_batches / shoot_items) whenever Supabase is
-- configured; localStorage is only the fallback when it is not, plus a
-- one-time migration source (see lib/shoot.ts). Safe to run twice.
-- AI suggestions live in the `ai` jsonb column with provenance (source +
-- confidence + alternatives) separate from the human-edited fields;
-- human edits always win. Pickup is NOT a batch field — it is fixed
-- ("Mile End or Adelaide City") and Marketplace-only (see lib/shoot.ts).
create table if not exists public.shoot_batches (
  id text primary key,
  name text not null default '',
  shoot_date date,
  default_postage numeric not null default 0,
  photo_ids text[] not null default '{}',
  stage text not null default 'setup',
  status text not null default 'draft',
  handed_over_at timestamptz,
  groups_confirmed boolean not null default false,
  batch_note text not null default '',
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shoot_items (
  id text primary key,
  batch_id text not null references public.shoot_batches (id) on delete cascade,
  photo_ids text[] not null default '{}',
  stage text not null default 'identify',
  work_status text not null default 'not-started',
  group_confidence text not null default 'medium',
  group_unsure boolean not null default false,
  is_bundle boolean not null default false,
  anchor_photo_id text not null default '',
  group_note text not null default '',
  ai jsonb not null default '{}'::jsonb,
  title text not null default '',
  category text not null default '',
  era_brand text not null default '',
  condition text not null default '',
  completeness text not null default '',
  flaws text not null default '',
  cost numeric not null default 0,
  weight_grams integer not null default 0,
  needs_photos text not null default '',
  photo_state jsonb not null default '{}'::jsonb,
  cleaned_urls jsonb not null default '{}'::jsonb,
  photo_preset text not null default 'white',
  price numeric not null default 0,
  lowest_accept numeric not null default 0,
  strategy text not null default 'market',
  fee_model_id text not null default 'ebay-free',
  comps jsonb not null default '[]'::jsonb,
  master_description text not null default '',
  copy jsonb not null default '{}'::jsonb,
  copy_edited jsonb not null default '{}'::jsonb,
  platforms jsonb not null default '{}'::jsonb,
  linked_item_id text not null default '',
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shoot_items_batch_id_idx on public.shoot_items (batch_id);

alter table public.shoot_batches enable row level security;
alter table public.shoot_items enable row level security;

drop policy if exists "Allow all for anon" on public.shoot_batches;
create policy "Allow all for anon" on public.shoot_batches for all to anon using (true) with check (true);
drop policy if exists "Allow all for anon" on public.shoot_items;
create policy "Allow all for anon" on public.shoot_items for all to anon using (true) with check (true);

grant select, insert, update, delete on public.shoot_batches to anon;
grant select, insert, update, delete on public.shoot_batches to authenticated;
grant all on public.shoot_batches to service_role;
grant select, insert, update, delete on public.shoot_items to anon;
grant select, insert, update, delete on public.shoot_items to authenticated;
grant all on public.shoot_items to service_role;

-- Public read + anon upload/delete for the item-photos bucket.
drop policy if exists "Public read item-photos" on storage.objects;
create policy "Public read item-photos"
  on storage.objects for select
  to anon
  using (bucket_id = 'item-photos');

drop policy if exists "Anon upload item-photos" on storage.objects;
create policy "Anon upload item-photos"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'item-photos');

drop policy if exists "Anon delete item-photos" on storage.objects;
create policy "Anon delete item-photos"
  on storage.objects for delete
  to anon
  using (bucket_id = 'item-photos');

-- Find Requests: public form submissions (shop /find-request).
create table if not exists public.find_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  phone text not null default '',
  looking_for text not null,
  category text not null default '',
  condition text not null default 'Any',
  max_price numeric,
  details text not null default '',
  status text not null default 'open'
);
alter table public.find_requests enable row level security;
drop policy if exists "Allow all for anon" on public.find_requests;
create policy "Allow all for anon" on public.find_requests for all to anon using (true) with check (true);
grant select, insert, update, delete on public.find_requests to anon;
grant select, insert, update, delete on public.find_requests to authenticated;
grant all on public.find_requests to service_role;
