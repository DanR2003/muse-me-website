CREATE TABLE public.survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  first_exhibition text NOT NULL,
  artworks jsonb NOT NULL,
  answers jsonb NOT NULL,
  preferences jsonb
);
GRANT INSERT ON public.survey_responses TO anon, authenticated;
GRANT ALL ON public.survey_responses TO service_role;
ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can submit a survey" ON public.survey_responses FOR INSERT TO anon, authenticated
WITH CHECK (first_exhibition IN ('static','generated') AND jsonb_typeof(answers) = 'object' AND pg_column_size(answers) < 4000 AND pg_column_size(artworks) < 4000);