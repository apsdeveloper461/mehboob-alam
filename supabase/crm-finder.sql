-- Lead finder (plan phase 4). Run after crm-reports.sql.
-- Google's terms let an app keep a place ID for as long as it likes, but not the
-- names, numbers or websites its search returns. So the CRM keeps only the place
-- ID from Google; everything else on a found lead is read from the business's own
-- website. Same rules as the other CRM tables: only the server's secret key reaches them.

-- Leads the finder added, under their own source (their stream stays "outreach").
alter table public.crm_leads drop constraint crm_leads_source_check;
alter table public.crm_leads add constraint crm_leads_source_check
  check (source in ('linkedin', 'fiverr', 'upwork', 'email', 'website', 'calcom', 'referral', 'social', 'finder', 'other'));

-- The Google place a found lead came from, so the same business is never offered twice.
alter table public.crm_leads add column place_id text check (place_id is null or length(place_id) between 1 and 300);
create unique index crm_leads_place_id_idx on public.crm_leads (place_id) where place_id is not null;

-- Each search, to keep inside the monthly limit (one Google request per page of up
-- to 20 businesses) and for the Outreach report.
create table public.crm_finder_searches (
  id bigint generated always as identity primary key,
  what text not null check (length(what) between 1 and 120),
  place text not null check (length(place) between 1 and 120),
  region text not null default '' check (length(region) <= 2),
  pages int not null default 1 check (pages between 1 and 3),
  found int not null default 0 check (found between 0 and 60),
  with_site int not null default 0 check (with_site between 0 and 60),
  searched_at timestamptz not null default now()
);
create index crm_finder_searches_at_idx on public.crm_finder_searches (searched_at);

-- Businesses you said no to, so the finder stops showing them.
create table public.crm_finder_skips (
  place_id text primary key check (length(place_id) between 1 and 300),
  created_at timestamptz not null default now()
);

alter table public.crm_finder_searches enable row level security;
alter table public.crm_finder_skips enable row level security;
revoke all on public.crm_finder_searches, public.crm_finder_skips from anon, authenticated, public;
grant select, insert, update, delete on public.crm_finder_searches, public.crm_finder_skips to service_role;
