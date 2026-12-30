-- Sign-in safety for /admin, in the Supabase project "mehboob-alam".
-- Only the site's server reaches these tables, with the secret key. The public
-- (anon) and signed-in (authenticated) roles get nothing, and RLS stays on with
-- no policies, so even a leaked publishable key reads no rows.

-- One row per signed-in device. The browser holds a signed token naming its row;
-- a revoked or expired row signs that device out at its next click.
create table public.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  two_step boolean not null default false,
  -- A short description such as "Chrome on Windows", never the full user agent.
  device text not null default '' check (length(device) <= 80),
  -- A hash of the address, never the address itself.
  ip_hash text not null default '' check (length(ip_hash) <= 64)
);

create index admin_sessions_live on public.admin_sessions (expires_at) where revoked_at is null;

-- Two-step sign-in. There is only ever one row (id 1).
-- totp_secret is encrypted on the server before it is saved; the key never leaves Vercel.
create table public.admin_security (
  id smallint primary key default 1 check (id = 1),
  totp_secret text,
  totp_pending text,
  totp_enabled_at timestamptz,
  -- The last 30-second step a code was accepted for, so a code works only once.
  totp_last_step bigint not null default 0,
  -- SHA-256 hashes of the unused recovery codes.
  recovery_codes text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.admin_sessions enable row level security;
alter table public.admin_security enable row level security;

revoke all on public.admin_sessions, public.admin_security from anon, authenticated, public;
