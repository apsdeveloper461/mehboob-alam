-- The site's own data, moved here from Vercel Blob on 2026-12-30: the CMS content and
-- its history, contact messages and rate limits, one row per file. Uploaded pictures and
-- PDFs live in the private Storage bucket "site-uploads". As with the CRM, only the
-- server's secret key reaches either; the public roles get nothing.

create table public.site_files (
  key text primary key check (key ~ '^[A-Za-z0-9][A-Za-z0-9/_.-]*$' and length(key) <= 300),
  body text not null,
  content_type text not null default 'application/json',
  size integer not null default 0,
  -- A hash of the body, so a save can say "only if nobody changed it since I read it".
  etag text not null,
  updated_at timestamptz not null default now()
);

-- Listing a folder ("content/history/") is a prefix search on the key.
create index site_files_key_prefix_idx on public.site_files (key text_pattern_ops);

alter table public.site_files enable row level security;
revoke all on public.site_files from anon, authenticated, public;
grant select, insert, update, delete on public.site_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-uploads', 'site-uploads', false, 4194304, array['image/webp', 'image/png', 'image/jpeg', 'application/pdf'])
on conflict (id) do nothing;
