-- Anonymous, consent-gated visitor analytics shared by all vendor storefronts.
-- No raw IP address, precise GPS, camera data, user-agent fingerprint or customer PII is stored.

create table if not exists public.visitor_sessions (
  session_id uuid primary key,
  visitor_id uuid not null,
  store_host text not null,
  current_path text not null default '/',
  referrer_host text,
  country_code text,
  region_code text,
  city text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists visitor_sessions_last_seen_idx
  on public.visitor_sessions (last_seen desc);
create index if not exists visitor_sessions_store_last_seen_idx
  on public.visitor_sessions (store_host, last_seen desc);
create index if not exists visitor_sessions_visitor_id_idx
  on public.visitor_sessions (visitor_id);

create table if not exists public.visitor_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.visitor_sessions(session_id) on delete cascade,
  visitor_id uuid not null,
  store_host text not null,
  event_name text not null check (event_name in ('page_view')),
  page_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists visitor_events_created_at_idx
  on public.visitor_events (created_at desc);
create index if not exists visitor_events_store_created_at_idx
  on public.visitor_events (store_host, created_at desc);

alter table public.visitor_sessions enable row level security;
alter table public.visitor_events enable row level security;

-- Browser roles receive no direct table privileges. Trusted server routes use service_role.
revoke all on table public.visitor_sessions from anon, authenticated;
revoke all on table public.visitor_events from anon, authenticated;
grant select, insert, update, delete on table public.visitor_sessions to service_role;
grant select, insert, update, delete on table public.visitor_events to service_role;
grant usage, select on sequence public.visitor_events_id_seq to service_role;

comment on table public.visitor_sessions is
  'Anonymous sessions recorded only after analytics consent. Stores approximate Vercel geo headers; never raw IP or precise GPS.';
comment on table public.visitor_events is
  'Consent-gated anonymous page-view events. Query strings and fragments are stripped before storage.';
