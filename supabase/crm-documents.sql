-- Document studio (crm_documents_v1).
-- Proposals keep their own terms (copied from your template when the proposal is made, then
-- editable), and the time they were sent. The document look, your details and the templates
-- live in crm_settings, so they need no table.

alter table public.crm_proposals
  add column if not exists terms text not null default '' check (length(terms) <= 20000),
  add column if not exists sent_at timestamptz;

-- Openings can now hold headings and lists, so they may be longer than before.
alter table public.crm_proposals drop constraint if exists crm_proposals_intro_check;
alter table public.crm_proposals add constraint crm_proposals_intro_check check (length(intro) <= 10000);

-- Proposals already sent take their last change as the day they were sent.
update public.crm_proposals set sent_at = updated_at where sent_at is null and status <> 'draft';
