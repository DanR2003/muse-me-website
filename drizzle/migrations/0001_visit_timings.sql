CREATE TABLE public.visit_timings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid not null,
  page text not null,
  details jsonb,
  started_at timestamptz not null,
  seconds numeric not null
);
GRANT INSERT ON public.visit_timings TO anon, authenticated;
GRANT ALL ON public.visit_timings TO service_role;
ALTER TABLE public.visit_timings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can log page time" ON public.visit_timings FOR INSERT TO anon, authenticated
WITH CHECK (length(page) < 100 AND seconds >= 0 AND seconds < 86400 AND (details IS NULL OR pg_column_size(details) < 2000));
CREATE INDEX visit_timings_session_idx ON public.visit_timings(session_id);
ALTER TABLE public.survey_responses ADD COLUMN session_id uuid;