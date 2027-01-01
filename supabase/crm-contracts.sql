-- Contracts and signing (crm_contracts_v1).
-- A contract starts from your contract template, usually from an accepted proposal. Once sent, its
-- words and the parties are frozen, so what the client signs is exactly what was sent. Signing
-- keeps the typed name, an optional drawn signature, the time, the IP address and browser, and a
-- SHA-256 fingerprint of the signed text.

create table public.crm_contracts (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  proposal_id bigint references public.crm_proposals (id) on delete set null,
  token uuid not null default gen_random_uuid() unique,
  title text not null check (length(title) between 1 and 200),
  scope jsonb not null default '[]' check (jsonb_typeof(scope) = 'array'),
  price_usd integer not null default 0 check (price_usd between 0 and 1000000),
  payment_plan text not null default 'half' check (payment_plan in ('half', 'thirds', 'full')),
  timeline text not null default '' check (length(timeline) <= 200),
  body text not null default '' check (length(body) <= 60000),
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'void')),
  -- Who it's between, copied when it's sent.
  owner_name text not null default '' check (length(owner_name) <= 200),
  client_name text not null default '' check (length(client_name) <= 200),
  client_business text not null default '' check (length(client_business) <= 200),
  client_email text not null default '' check (length(client_email) <= 200),
  sent_at timestamptz,
  viewed_at timestamptz,
  reminded_at timestamptz,
  -- The signature.
  signed_at timestamptz,
  signer_name text not null default '' check (length(signer_name) <= 200),
  signer_ip text not null default '' check (length(signer_ip) <= 100),
  signer_agent text not null default '' check (length(signer_agent) <= 300),
  signature text not null default '' check (length(signature) <= 30000),
  fingerprint text not null default '' check (fingerprint = '' or fingerprint ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crm_contracts_lead_idx on public.crm_contracts (lead_id);
create index crm_contracts_proposal_idx on public.crm_contracts (proposal_id);
-- The reminder pass looks only at contracts waiting for a signature.
create index crm_contracts_waiting_idx on public.crm_contracts (sent_at) where status = 'sent';

alter table public.crm_contracts enable row level security;
revoke all on public.crm_contracts from anon, authenticated, public;
grant select, insert, update, delete on public.crm_contracts to service_role;

-- Contract events get their own label on the lead's timeline.
alter table public.crm_activities drop constraint crm_activities_kind_check;
alter table public.crm_activities add constraint crm_activities_kind_check
  check (kind in ('note', 'message', 'call', 'email', 'stage', 'booking', 'form', 'email_out', 'email_in', 'auto', 'agent', 'visit', 'proposal', 'payment', 'contract'));
