-- Menu and reports (plan phase 3). Run after crm-people.sql.
-- Business costs that belong to no one sale (tools, subscriptions, ads), for the
-- Money report, and the template each sequence email came from, for the Outreach
-- report. Same rules as the other CRM tables: only the server's secret key reaches them.

create table public.crm_costs (
  id bigint generated always as identity primary key,
  label text not null check (length(label) between 1 and 120),
  category text not null default 'tools' check (category in ('tools', 'subscriptions', 'ads', 'hardware', 'services', 'other')),
  amount_cents bigint not null check (amount_cents between 1 and 100000000),
  -- A monthly cost is charged every month on the day it started, until it ends.
  repeats text not null default 'once' check (repeats in ('once', 'monthly')),
  started_on date not null default current_date,
  ended_on date check (ended_on is null or ended_on >= started_on),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crm_costs_started_on_idx on public.crm_costs (started_on);

alter table public.crm_emails add column template_id bigint references public.crm_templates (id) on delete set null;
create index crm_emails_template_idx on public.crm_emails (template_id) where template_id is not null;

-- The reports read paid payments and payouts by date.
create index crm_payments_paid_on_idx on public.crm_payments (paid_on) where status = 'paid';
create index crm_payouts_paid_on_idx on public.crm_payouts (paid_on);

alter table public.crm_costs enable row level security;
revoke all on public.crm_costs from anon, authenticated, public;
grant select, insert, update, delete on public.crm_costs to service_role;
