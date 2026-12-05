-- Store precise visitor GPS only after explicit cookie choice and browser geolocation permission.
alter table public.visitor_sessions
  add column if not exists precise_latitude double precision,
  add column if not exists precise_longitude double precision,
  add column if not exists precise_accuracy_m double precision,
  add column if not exists precise_location_captured_at timestamptz;

alter table public.visitor_sessions
  add constraint visitor_sessions_precise_latitude_range
    check (precise_latitude is null or (precise_latitude >= -90 and precise_latitude <= 90)),
  add constraint visitor_sessions_precise_longitude_range
    check (precise_longitude is null or (precise_longitude >= -180 and precise_longitude <= 180)),
  add constraint visitor_sessions_precise_accuracy_nonnegative
    check (precise_accuracy_m is null or precise_accuracy_m >= 0);

comment on column public.visitor_sessions.precise_latitude is
  'Precise GPS latitude collected only after the visitor opts into location access and grants the browser permission.';
comment on column public.visitor_sessions.precise_longitude is
  'Precise GPS longitude collected only after the visitor opts into location access and grants the browser permission.';
comment on column public.visitor_sessions.precise_accuracy_m is
  'Browser-reported horizontal accuracy in meters for the consented visitor GPS capture.';
comment on column public.visitor_sessions.precise_location_captured_at is
  'Timestamp of the consented browser GPS capture.';
