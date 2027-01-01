-- People who earn from a sale or take a cut of it (sales and money plan, phase 2):
-- partners who bring clients, salespeople who close them, developers and helpers
-- who do the work, and platforms such as Fiverr and Upwork.
-- Like every CRM table, only the site's server reaches these, with the secret key.

create table public.crm_people (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 120),
  email text not null default '' check (length(email) <= 200),
  role text not null check (role in ('partner', 'salesperson', 'developer', 'platform')),
  job_title text not null default '' check (length(job_title) <= 80),
  active boolean not null default true,
  -- Their own pay rule. Empty means they follow their role's rule. Platforms use fee_bp instead.
  rule jsonb check (rule is null or jsonb_typeof(rule) = 'object'),
  -- Platforms only: the share of the sale price they keep, in basis points (1% = 100).
  fee_bp integer check (fee_bp between 0 and 10000),
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crm_people_role_idx on public.crm_people (role);
create unique index crm_people_email_role_idx on public.crm_people (lower(email), role) where email <> '';

-- The pay rule each role starts with, and when that pay becomes owed.
create table public.crm_role_rules (
  role text primary key check (role in ('partner', 'salesperson', 'developer')),
  rule jsonb not null check (jsonb_typeof(rule) = 'object'),
  owed_when text not null default 'as_client_pays' check (owed_when in ('as_client_pays', 'on_delivery')),
  updated_at timestamptz not null default now()
);

-- Everyone paid from a sale. The rule is copied in when they're added, so changing
-- a rule later never changes a past sale. amount_cents, when set, replaces the rule.
create table public.crm_sale_shares (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.crm_sales (id) on delete cascade,
  person_id bigint not null references public.crm_people (id) on delete restrict,
  part text not null check (part in ('brought', 'closed', 'work')),
  rule jsonb not null check (jsonb_typeof(rule) = 'object'),
  amount_cents bigint check (amount_cents between 0 and 100000000),
  owed_when text not null default 'as_client_pays' check (owed_when in ('as_client_pays', 'on_delivery')),
  -- For work: what to deliver, by when, and how far along it is.
  work text not null default '' check (length(work) <= 2000),
  due_on date,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'delivered')),
  delivered_on date,
  created_at timestamptz not null default now(),
  unique (sale_id, person_id, part)
);
create index crm_sale_shares_person_idx on public.crm_sale_shares (person_id);

-- Money you paid out to a person.
create table public.crm_payouts (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.crm_people (id) on delete restrict,
  amount_cents bigint not null check (amount_cents between 1 and 100000000),
  paid_on date not null default current_date,
  method text not null default '' check (length(method) <= 60),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index crm_payouts_person_idx on public.crm_payouts (person_id, paid_on desc);

-- Who brought a lead (a partner or platform) and which salesperson works it.
alter table public.crm_leads
  add column brought_by bigint references public.crm_people (id) on delete set null,
  add column assigned_to bigint references public.crm_people (id) on delete set null;

-- The stream a lead belongs to, worked out from where it came from, so it never drifts.
alter table public.crm_leads
  add column stream text generated always as (
    case
      when brought_by is not null or source in ('fiverr', 'upwork', 'referral') then 'partner'
      when source in ('website', 'calcom') then 'website'
      else 'outreach'
    end
  ) stored;

create index crm_leads_brought_by_idx on public.crm_leads (brought_by) where brought_by is not null;
create index crm_leads_assigned_to_idx on public.crm_leads (assigned_to) where assigned_to is not null;
create index crm_leads_stream_idx on public.crm_leads (stream);

alter table public.crm_people enable row level security;
alter table public.crm_role_rules enable row level security;
alter table public.crm_sale_shares enable row level security;
alter table public.crm_payouts enable row level security;
revoke all on public.crm_people, public.crm_role_rules, public.crm_sale_shares, public.crm_payouts from anon, authenticated, public;
grant select, insert, update, delete on public.crm_people, public.crm_role_rules, public.crm_sale_shares, public.crm_payouts to service_role;
