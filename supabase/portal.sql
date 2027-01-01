-- Portal (plan phase 5). Run after crm-finder.sql.
-- Partners, salespeople, developers and clients sign in at /portal with a link
-- sent to their email. No passwords. Each person sees only their own leads,
-- sales, work and money; the pages load everything on the server with the
-- secret key, so these tables stay closed to the browser like the others.

-- Who may sign in. You switch it on per person and per client.
alter table public.crm_people add column portal_access boolean not null default false;
alter table public.crm_leads add column portal_access boolean not null default false;

-- Sign-in links. Only a hash of each link is kept, and a link works once.
create table public.portal_links (
  id bigint generated always as identity primary key,
  email text not null check (length(email) between 3 and 200 and email = lower(email)),
  token_hash text not null unique check (length(token_hash) = 64),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index portal_links_email_idx on public.portal_links (email, created_at desc);

-- Signed-in browsers. The cookie holds a random token; only its hash is kept here.
create table public.portal_sessions (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) between 3 and 200 and email = lower(email)),
  token_hash text not null unique check (length(token_hash) = 64),
  device text not null default '' check (length(device) <= 80),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index portal_sessions_email_idx on public.portal_sessions (email) where revoked_at is null;

-- Links a client sees on their project: the live site, a shared folder, a design file.
create table public.crm_project_links (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  label text not null check (length(label) between 1 and 120),
  url text not null check (url ~ '^https?://' and length(url) <= 1000),
  -- The developer who added it while delivering, or empty when you did.
  added_by bigint references public.crm_people (id) on delete set null,
  created_at timestamptz not null default now()
);
create index crm_project_links_lead_idx on public.crm_project_links (lead_id);
create index crm_project_links_added_by_idx on public.crm_project_links (added_by) where added_by is not null;

alter table public.portal_links enable row level security;
alter table public.portal_sessions enable row level security;
alter table public.crm_project_links enable row level security;
revoke all on public.portal_links, public.portal_sessions, public.crm_project_links from anon, authenticated, public;
grant select, insert, update, delete on public.portal_links, public.portal_sessions, public.crm_project_links to service_role;
