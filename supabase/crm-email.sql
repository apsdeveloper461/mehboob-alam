-- Phase 1 of the CRM: email. Sent and received mail, templates, sequences,
-- the do-not-contact list, settings and timed jobs. Same rules as crm.sql:
-- only the server's secret key reaches these tables.

-- A lead's private token signs its unsubscribe link (and, later, personal links).
alter table public.crm_leads
  add column token uuid not null default gen_random_uuid(),
  add column time_zone text not null default '' check (length(time_zone) <= 60),
  add column sole_trader boolean not null default false,
  add column opener text not null default '' check (length(opener) <= 500);

create unique index crm_leads_token_idx on public.crm_leads (token);

alter table public.crm_activities drop constraint crm_activities_kind_check;
alter table public.crm_activities add constraint crm_activities_kind_check
  check (kind in ('note', 'message', 'call', 'email', 'stage', 'booking', 'form', 'email_out', 'email_in', 'auto'));

create table public.crm_templates (
  id bigint generated always as identity primary key,
  name text not null unique check (length(name) between 1 and 100),
  subject text not null default '' check (length(subject) <= 200),
  body text not null default '' check (length(body) <= 10000),
  updated_at timestamptz not null default now()
);

-- steps: [{ "day": 0, "kind": "email", "template_id": 1 } | { "day": 7, "kind": "task", "task": "..." }]
create table public.crm_sequences (
  id bigint generated always as identity primary key,
  name text not null unique check (length(name) between 1 and 100),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  updated_at timestamptz not null default now()
);

create table public.crm_enrollments (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  sequence_id bigint not null references public.crm_sequences (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'done', 'stopped')),
  step integer not null default 0 check (step >= 0),
  started_at timestamptz not null default now(),
  next_at timestamptz not null default now(),
  stop_reason text not null default '',
  updated_at timestamptz not null default now()
);

-- One running sequence per lead at a time.
create unique index crm_enrollments_one_active_idx on public.crm_enrollments (lead_id) where status = 'active';
create index crm_enrollments_due_idx on public.crm_enrollments (next_at) where status = 'active';
create index crm_enrollments_sequence_idx on public.crm_enrollments (sequence_id);

create table public.crm_emails (
  id bigint generated always as identity primary key,
  -- Empty for mail from someone who isn't a lead yet and couldn't be matched.
  lead_id bigint references public.crm_leads (id) on delete cascade,
  direction text not null check (direction in ('out', 'in')),
  status text not null check (status in ('draft', 'queued', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'received', 'rejected')),
  origin text not null default 'manual' check (origin in ('manual', 'sequence', 'rule', 'writer', 'reply', 'system')),
  to_email text not null default '' check (length(to_email) <= 320),
  from_email text not null default '' check (length(from_email) <= 320),
  subject text not null default '' check (length(subject) <= 300),
  body text not null default '' check (length(body) <= 50000),
  provider_id text unique,
  message_id text not null default '' check (length(message_id) <= 500),
  in_reply_to text not null default '' check (length(in_reply_to) <= 500),
  enrollment_id bigint references public.crm_enrollments (id) on delete set null,
  send_at timestamptz,
  sent_at timestamptz,
  error text not null default '' check (length(error) <= 1000),
  created_at timestamptz not null default now()
);

create index crm_emails_lead_idx on public.crm_emails (lead_id, created_at desc);
create index crm_emails_queue_idx on public.crm_emails (send_at) where status = 'queued';
create index crm_emails_status_idx on public.crm_emails (status, created_at);
create index crm_emails_sent_idx on public.crm_emails (sent_at) where direction = 'out';
create index crm_emails_enrollment_idx on public.crm_emails (enrollment_id) where enrollment_id is not null;

-- The do-not-contact list: nothing is ever sent to these addresses.
create table public.crm_suppressions (
  email text primary key check (email = lower(email) and length(email) between 3 and 320),
  reason text not null check (reason in ('unsubscribe', 'bounce', 'complaint', 'manual')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now()
);

create table public.crm_settings (
  key text primary key check (length(key) between 1 and 60),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Work that waits for a date: "bring the lead back in 90 days" and the like.
create table public.crm_jobs (
  id bigint generated always as identity primary key,
  lead_id bigint references public.crm_leads (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 40),
  run_at timestamptz not null,
  payload jsonb not null default '{}',
  done_at timestamptz,
  error text not null default '' check (length(error) <= 1000),
  created_at timestamptz not null default now()
);

create index crm_jobs_due_idx on public.crm_jobs (run_at) where done_at is null;
create index crm_jobs_lead_idx on public.crm_jobs (lead_id);

alter table public.crm_templates enable row level security;
alter table public.crm_sequences enable row level security;
alter table public.crm_enrollments enable row level security;
alter table public.crm_emails enable row level security;
alter table public.crm_suppressions enable row level security;
alter table public.crm_settings enable row level security;
alter table public.crm_jobs enable row level security;

revoke all on public.crm_templates, public.crm_sequences, public.crm_enrollments, public.crm_emails,
  public.crm_suppressions, public.crm_settings, public.crm_jobs from anon, authenticated, public;

grant select, insert, update, delete on public.crm_templates, public.crm_sequences, public.crm_enrollments,
  public.crm_emails, public.crm_suppressions, public.crm_settings, public.crm_jobs to service_role;
