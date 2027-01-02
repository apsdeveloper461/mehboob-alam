-- Invoices and client receipts (crm_invoices_v1).
-- An invoice is a payment with a number, a private link for the client and a trail: issued, sent,
-- opened, "I've paid" pressed, paid (with optional proof). Numbers are given by the database the
-- moment a payment is invoiced or paid, one after another per year, like INV-2027-0001, with the
-- prefix from your document details. A cancelled invoice keeps its number, so none is reused.

alter table public.crm_payments
  add column invoice_no text unique check (invoice_no is null or invoice_no ~ '^[A-Z0-9]{1,10}-[0-9]{4}-[0-9]{4,}$'),
  add column token uuid not null default gen_random_uuid() unique,
  add column issued_on date,
  -- The words under the amount. Empty means it still follows your invoice template; sending fixes them.
  add column notes text check (notes is null or length(notes) <= 5000),
  add column sent_at timestamptz,
  add column viewed_at timestamptz,
  add column client_says_paid_at timestamptz,
  -- A screenshot or PDF of the payment, in the private uploads bucket, never served publicly.
  add column proof_path text check (proof_path is null or proof_path ~ '^uploads/proofs/[0-9a-f]{16}\.(webp|pdf)$');

-- How a client pays you by each method, in your own words, with an optional pay link.
alter table public.crm_payment_methods
  add column instructions text not null default '' check (length(instructions) <= 2000),
  add column pay_link text not null default '' check (pay_link = '' or (pay_link ~ '^https://' and length(pay_link) <= 500));

-- The last number used in each year.
create table public.crm_invoice_counters (
  year integer primary key check (year between 2000 and 2999),
  last_no integer not null default 0 check (last_no >= 0)
);
alter table public.crm_invoice_counters enable row level security;
revoke all on public.crm_invoice_counters from anon, authenticated, public;
grant select, insert, update, delete on public.crm_invoice_counters to service_role;

-- Gives a payment its number (and date) when it becomes an invoice or is paid without one.
-- The counter row is locked by the upsert, so two invoices at once never get the same number,
-- and a rolled-back insert hands its number back.
create or replace function public.crm_number_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  prefix text;
  y integer;
  n integer;
begin
  if new.invoice_no is not null or new.status not in ('invoiced', 'paid') then
    return new;
  end if;
  new.issued_on := coalesce(new.issued_on, (now() at time zone 'Asia/Karachi')::date);
  select upper(value ->> 'invoicePrefix') into prefix from public.crm_settings where key = 'document_details';
  if prefix is null or prefix !~ '^[A-Z0-9]{1,10}$' then
    prefix := 'INV';
  end if;
  y := extract(year from new.issued_on)::integer;
  insert into public.crm_invoice_counters as c (year, last_no) values (y, 1)
    on conflict (year) do update set last_no = c.last_no + 1
    returning c.last_no into n;
  -- lpad would cut a fifth digit off, so past 9999 the number is written in full.
  new.invoice_no := prefix || '-' || y::text || '-' || case when n < 10000 then lpad(n::text, 4, '0') else n::text end;
  return new;
end;
$$;
revoke all on function public.crm_number_invoice() from public, anon, authenticated;

create trigger crm_payments_number
  before insert or update of status on public.crm_payments
  for each row execute function public.crm_number_invoice();

-- Number the invoices made before this, oldest first, dated the day they were added.
do $$
declare
  r record;
begin
  for r in select id from public.crm_payments where invoice_no is null and status in ('invoiced', 'paid') order by created_at, id loop
    update public.crm_payments set issued_on = coalesce(issued_on, created_at::date), status = status where id = r.id;
  end loop;
end;
$$;
