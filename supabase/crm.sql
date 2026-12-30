-- The sales CRM behind /admin/crm, in the Supabase project "mehboob-alam".
-- Only the site's server reaches these tables, with the secret key. The public
-- (anon) and signed-in (authenticated) roles get nothing, and RLS stays on with
-- no policies, so even a leaked publishable key reads no rows.

create table public.crm_leads (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 200),
  business text not null default '',
  kind text not null default '',
  email text not null default '',
  phone text not null default '',
  country text not null default '',
  link text not null default '',
  source text not null default 'other'
    check (source in ('linkedin', 'fiverr', 'upwork', 'email', 'website', 'calcom', 'referral', 'social', 'other')),
  stage text not null default 'new'
    check (stage in ('new', 'contacted', 'replied', 'call_booked', 'proposal_sent', 'won', 'lost')),
  package text not null default '',
  value_usd integer not null default 0 check (value_usd >= 0),
  lost_reason text not null default '',
  next_step text not null default '',
  next_step_on date,
  call_at timestamptz,
  cal_booking_uid text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  stage_changed_at timestamptz not null default now()
);

create index crm_leads_stage_idx on public.crm_leads (stage);
create index crm_leads_next_step_on_idx on public.crm_leads (next_step_on) where next_step_on is not null;
create index crm_leads_email_idx on public.crm_leads (lower(email)) where email <> '';
create index crm_leads_created_at_idx on public.crm_leads (created_at);

-- Everything that happened with a lead, newest first on its page.
create table public.crm_activities (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  kind text not null check (kind in ('note', 'message', 'call', 'email', 'stage', 'booking', 'form')),
  body text not null default '',
  -- Set on kind = 'stage': the stage the lead moved to, for the monthly numbers.
  stage text,
  created_at timestamptz not null default now()
);

create index crm_activities_lead_id_idx on public.crm_activities (lead_id, created_at desc);
create index crm_activities_stage_idx on public.crm_activities (stage, created_at) where stage is not null;

-- Outreach messages sent, counted per day and channel with the "+1" buttons.
create table public.crm_outreach (
  day date not null,
  channel text not null check (channel in ('linkedin', 'fiverr', 'upwork', 'email', 'social', 'other')),
  sent integer not null default 0 check (sent >= 0),
  primary key (day, channel)
);

create function public.crm_touch() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
  end if;
  return new;
end $$;

create trigger crm_leads_touch before update on public.crm_leads
for each row execute function public.crm_touch();

-- Adds to a day's count in one step, so two quick clicks both count.
create function public.crm_count_outreach(p_day date, p_channel text, p_by integer) returns integer
language sql security invoker set search_path = '' as $$
  insert into public.crm_outreach (day, channel, sent) values (p_day, p_channel, greatest(p_by, 0))
  on conflict (day, channel) do update set sent = greatest(public.crm_outreach.sent + p_by, 0)
  returning sent;
$$;

alter table public.crm_leads enable row level security;
alter table public.crm_activities enable row level security;
alter table public.crm_outreach enable row level security;

revoke all on public.crm_leads, public.crm_activities, public.crm_outreach from anon, authenticated, public;
revoke all on function public.crm_touch(), public.crm_count_outreach(date, text, integer) from anon, authenticated, public;

grant select, insert, update, delete on public.crm_leads, public.crm_activities, public.crm_outreach to service_role;
grant execute on function public.crm_count_outreach(date, text, integer) to service_role;
