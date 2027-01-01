-- pispace visitor registry: who entered the app, and when.
-- Run once in Supabase SQL Editor. Access is server-side only via the
-- service role key; row level security stays on with no public policies,
-- so anonymous/authenticated clients cannot read or write this table.

create table if not exists public.pispace_visitors (
    username text primary key,
    first_visit_at timestamptz not null default now(),
    last_visit_at timestamptz not null default now(),
    visit_count integer not null default 1 check (visit_count >= 1)
);

alter table public.pispace_visitors enable row level security;
