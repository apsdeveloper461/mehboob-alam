-- Plan phase 7: a private lead address per partner, so their own CRM (or
-- Zapier, Make, n8n) can send leads straight in. Only a hash of the address's
-- key is kept; the key itself is shown once, when it is made.
-- Run once in the Supabase SQL editor, after portal.sql. Safe to run again.

alter table public.crm_people add column if not exists lead_key_hash text;
alter table public.crm_people add column if not exists lead_key_made_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'crm_people_lead_key_hash_check') then
    alter table public.crm_people add constraint crm_people_lead_key_hash_check check (lead_key_hash is null or length(lead_key_hash) = 64);
  end if;
end $$;

-- One partner per key, and a fast lookup when a lead arrives.
create unique index if not exists crm_people_lead_key_hash_key on public.crm_people (lead_key_hash) where lead_key_hash is not null;
