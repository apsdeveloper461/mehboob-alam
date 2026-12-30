-- Phase 2 of the CRM: agents that draft while you approve. What the research
-- agent learns about a lead, the call brief, and why a draft was written.

alter table public.crm_leads
  add column research text not null default '' check (length(research) <= 4000),
  add column problems jsonb not null default '[]' check (jsonb_typeof(problems) = 'array'),
  add column fit_score smallint check (fit_score between 0 and 100),
  add column researched_at timestamptz,
  add column call_brief text not null default '' check (length(call_brief) <= 8000),
  add column call_brief_for timestamptz;

alter table public.crm_emails
  add column reply_category text not null default '' check (length(reply_category) <= 40),
  add column agent_note text not null default '' check (length(agent_note) <= 1000);

create index crm_emails_drafts_idx on public.crm_emails (created_at) where status = 'draft';
create index crm_leads_call_at_idx on public.crm_leads (call_at) where call_at is not null;

alter table public.crm_activities drop constraint crm_activities_kind_check;
alter table public.crm_activities add constraint crm_activities_kind_check
  check (kind in ('note', 'message', 'call', 'email', 'stage', 'booking', 'form', 'email_out', 'email_in', 'auto', 'agent'));
