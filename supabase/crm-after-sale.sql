-- Phase 3 of the CRM: inbound website checks, personal links, proposals,
-- payments and the follow-ups after a project is delivered.

alter table public.crm_leads
  add column delivered_on date,
  add column last_visit_at timestamptz,
  add column site_score smallint check (site_score between 0 and 100);

alter table public.crm_activities drop constraint crm_activities_kind_check;
alter table public.crm_activities add constraint crm_activities_kind_check
  check (kind in ('note', 'message', 'call', 'email', 'stage', 'booking', 'form', 'email_out', 'email_in', 'auto', 'agent', 'visit', 'proposal', 'payment'));

create table public.crm_proposals (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  package text not null default '' check (length(package) <= 100),
  title text not null check (length(title) between 1 and 200),
  intro text not null default '' check (length(intro) <= 4000),
  scope jsonb not null default '[]' check (jsonb_typeof(scope) = 'array'),
  price_usd integer not null check (price_usd between 0 and 1000000),
  timeline text not null default '' check (length(timeline) <= 200),
  payment_plan text not null default 'half' check (payment_plan in ('half', 'thirds', 'full')),
  valid_until date,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'declined', 'withdrawn')),
  viewed_at timestamptz,
  accepted_at timestamptz,
  accepted_name text not null default '' check (length(accepted_name) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crm_proposals_lead_idx on public.crm_proposals (lead_id);

create table public.crm_payments (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  proposal_id bigint references public.crm_proposals (id) on delete set null,
  label text not null check (length(label) between 1 and 200),
  amount_usd integer not null check (amount_usd between 0 and 1000000),
  due_on date,
  status text not null default 'invoiced' check (status in ('planned', 'invoiced', 'paid', 'cancelled')),
  paid_on date,
  reminded_at timestamptz,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index crm_payments_lead_idx on public.crm_payments (lead_id);
create index crm_payments_open_idx on public.crm_payments (due_on) where status = 'invoiced';
create index crm_payments_proposal_idx on public.crm_payments (proposal_id);

alter table public.crm_proposals enable row level security;
alter table public.crm_payments enable row level security;
revoke all on public.crm_proposals, public.crm_payments from anon, authenticated, public;
grant select, insert, update, delete on public.crm_proposals, public.crm_payments to service_role;
