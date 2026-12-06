-- The browser client uses the anonymous Supabase key.  The original schema
-- enabled RLS for the app-owned tables but omitted policies for the preexisting
-- voters and votes tables, causing all voter imports and published votes to
-- fail.  These policies match the existing demo policies in the base schema.
--
-- This is suitable only for the presentation/demo deployment.  A production
-- deployment must replace it with authenticated, role-scoped policies and
-- server-side handling for biometric data.

ALTER TABLE public.voters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public demo access on voters" ON public.voters;
DROP POLICY IF EXISTS "Allow public demo access on votes" ON public.votes;

CREATE POLICY "Allow public demo access on voters"
  ON public.voters FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public demo access on votes"
  ON public.votes FOR ALL
  USING (true)
  WITH CHECK (true);
