-- Money per sale (plan phase 1). Run after crm-after-sale.sql.
-- A won deal becomes a sale. Each sale has its own fee, tax and cost lines,
-- so net profit and your share can be worked out per sale.
-- Money is kept in cents and percentages in basis points (1% = 100), so nothing rounds wrongly.

create table public.crm_payment_methods (
  id bigint generated always as identity primary key,
  name text not null unique check (length(name) between 1 and 60),
  transaction_bp integer not null default 0 check (transaction_bp between 0 and 10000),
  withdrawal_bp integer not null default 0 check (withdrawal_bp between 0 and 10000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.crm_sales (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.crm_leads (id) on delete cascade,
  proposal_id bigint unique references public.crm_proposals (id) on delete set null,
  title text not null check (length(title) between 1 and 200),
  package text not null default '' check (length(package) <= 100),
  price_cents bigint not null check (price_cents between 0 and 100000000),
  closed_on date not null default current_date,
  payment_method_id bigint references public.crm_payment_methods (id) on delete set null,
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crm_sales_lead_idx on public.crm_sales (lead_id);
create index crm_sales_closed_on_idx on public.crm_sales (closed_on);
create index crm_sales_method_idx on public.crm_sales (payment_method_id);

-- One line is either a percentage of the sale price or a fixed amount.
-- `auto` lines were filled in from the payment method or the default tax, and are
-- replaced when the payment method changes; a line you edit stops being auto.
create table public.crm_sale_lines (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.crm_sales (id) on delete cascade,
  kind text not null check (kind in ('platform_fee', 'transaction_fee', 'withdrawal_fee', 'government_tax', 'project_cost', 'other')),
  label text not null check (length(label) between 1 and 120),
  percent_bp integer check (percent_bp between 0 and 10000),
  amount_cents bigint check (amount_cents between 0 and 100000000),
  auto boolean not null default false,
  created_at timestamptz not null default now(),
  check ((percent_bp is null) <> (amount_cents is null))
);
create index crm_sale_lines_sale_idx on public.crm_sale_lines (sale_id);

alter table public.crm_payments add column sale_id bigint references public.crm_sales (id) on delete set null;
create index crm_payments_sale_idx on public.crm_payments (sale_id);

alter table public.crm_payment_methods enable row level security;
alter table public.crm_sales enable row level security;
alter table public.crm_sale_lines enable row level security;
revoke all on public.crm_payment_methods, public.crm_sales, public.crm_sale_lines from anon, authenticated, public;
grant select, insert, update, delete on public.crm_payment_methods, public.crm_sales, public.crm_sale_lines to service_role;
