-- Payout receipts (crm_payout_receipts_v1).
-- Every payout you record gets a receipt number (like PAY-2027-0001, one after another per year,
-- with the prefix from your document details), a private link for the person you paid, an
-- optional proof of payment, and a copy of their balance as it stood when you paid: what was owed
-- before, what is still owed after, and which sales it pays for. The copy is what the receipt
-- shows, so later changes to a sale never change a receipt already sent.

alter table public.crm_payouts
  add column receipt_no text unique check (receipt_no is null or receipt_no ~ '^[A-Z0-9]{1,10}-[0-9]{4}-[0-9]{4,}$'),
  add column token uuid not null default gen_random_uuid() unique,
  -- A screenshot or PDF of the transfer, in the private uploads bucket. Only you and they can open it.
  add column proof_path text check (proof_path is null or proof_path ~ '^uploads/proofs/[0-9a-f]{16}\.(webp|pdf)$'),
  add column owed_before_cents bigint check (owed_before_cents >= 0),
  add column owed_after_cents bigint check (owed_after_cents >= 0),
  add column ahead_cents bigint check (ahead_cents >= 0),
  -- What it pays for, oldest owed first: [{"label": "...", "cents": 1234}, ...].
  add column covers jsonb not null default '[]'::jsonb check (jsonb_typeof(covers) = 'array' and jsonb_array_length(covers) <= 200),
  -- The words under the amount. Empty means it follows your payout receipt template.
  add column notes text check (notes is null or length(notes) <= 5000),
  add column sent_at timestamptz,
  add column viewed_at timestamptz;

-- The last receipt number used in each year.
create table public.crm_payout_counters (
  year integer primary key check (year between 2000 and 2999),
  last_no integer not null default 0 check (last_no >= 0)
);
alter table public.crm_payout_counters enable row level security;
revoke all on public.crm_payout_counters from anon, authenticated, public;
grant select, insert, update, delete on public.crm_payout_counters to service_role;

-- The next receipt number for a year. The counter row is locked by the upsert, so two payouts at
-- once never get the same number, and a rolled-back insert hands its number back.
create or replace function public.crm_next_payout_no(y integer)
returns text
language plpgsql
set search_path = ''
as $$
declare
  prefix text;
  n integer;
begin
  select upper(value ->> 'payoutPrefix') into prefix from public.crm_settings where key = 'document_details';
  if prefix is null or prefix !~ '^[A-Z0-9]{1,10}$' then
    prefix := 'PAY';
  end if;
  insert into public.crm_payout_counters as c (year, last_no) values (y, 1)
    on conflict (year) do update set last_no = c.last_no + 1
    returning c.last_no into n;
  -- lpad would cut a fifth digit off, so past 9999 the number is written in full.
  return prefix || '-' || y::text || '-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end;
end;
$$;
revoke all on function public.crm_next_payout_no(integer) from public, anon, authenticated;

-- Numbers each payout as it's recorded, in the year it was paid.
create or replace function public.crm_number_payout()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.receipt_no is null then
    new.receipt_no := public.crm_next_payout_no(extract(year from new.paid_on)::integer);
  end if;
  return new;
end;
$$;
revoke all on function public.crm_number_payout() from public, anon, authenticated;

create trigger crm_payouts_number
  before insert on public.crm_payouts
  for each row execute function public.crm_number_payout();

-- Number the payouts recorded before this, oldest first.
do $$
declare
  r record;
begin
  for r in select id, paid_on from public.crm_payouts where receipt_no is null order by paid_on, id loop
    update public.crm_payouts set receipt_no = public.crm_next_payout_no(extract(year from r.paid_on)::integer) where id = r.id;
  end loop;
end;
$$;
