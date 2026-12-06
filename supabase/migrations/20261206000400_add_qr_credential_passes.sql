-- Opaque QR bearer passes. The QR URL contains a high-entropy token, never a voter ID.
CREATE TABLE IF NOT EXISTS public.credential_passes (
  token text PRIMARY KEY,
  voter_id uuid NOT NULL REFERENCES public.voters(id) ON DELETE CASCADE,
  pass_type text NOT NULL CHECK (pass_type IN ('identity', 'booth-pass')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  UNIQUE (voter_id, pass_type)
);

ALTER TABLE public.credential_passes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.credential_passes FROM anon, authenticated;

-- Creates (or returns) one stable, 256-bit opaque pass token per voter/pass type.
-- The app has no server-side identity provider yet, so issuance is demo-oriented;
-- production deployments should restrict this function to authenticated owners/admins.
CREATE OR REPLACE FUNCTION public.issue_credential_pass(p_voter_id uuid, p_pass_type text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_token text;
  new_token text;
BEGIN
  IF p_pass_type NOT IN ('identity', 'booth-pass') THEN
    RAISE EXCEPTION 'Invalid credential pass type';
  END IF;

  SELECT token INTO existing_token
  FROM public.credential_passes
  WHERE voter_id = p_voter_id
    AND pass_type = p_pass_type
    AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at > now());

  IF existing_token IS NOT NULL THEN
    RETURN existing_token;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.voters WHERE id = p_voter_id) THEN
    RAISE EXCEPTION 'Voter not found';
  END IF;

  new_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.credential_passes (token, voter_id, pass_type)
  VALUES (new_token, p_voter_id, p_pass_type)
  ON CONFLICT (voter_id, pass_type) DO UPDATE
    SET revoked_at = NULL, expires_at = NULL
  RETURNING token INTO new_token;

  RETURN new_token;
END;
$$;

-- Resolves only a valid pass token and returns the minimum credential view needed by the QR page.
CREATE OR REPLACE FUNCTION public.resolve_credential_pass(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'passType', pass.pass_type,
    'voterId', voter.id,
    'name', voter.name,
    'voterIdNumber', voter.voter_id,
    'constituency', voter.location,
    'registeredAt', voter.created_at,
    'boothId', booth.id,
    'boothName', booth.name,
    'boothConstituency', booth.constituency,
    'elections', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', election.id, 'title', election.title, 'status', election.status) ORDER BY election.title)
      FROM public.booth_elections booth_election
      JOIN public.elections election ON election.id = booth_election.election_id
      WHERE booth_election.booth_id = booth.id
    ), '[]'::jsonb)
  )
  FROM public.credential_passes pass
  JOIN public.voters voter ON voter.id = pass.voter_id
  LEFT JOIN public.booth_voters booth_voter ON booth_voter.voter_id = voter.id::text
  LEFT JOIN public.booths booth ON booth.id = booth_voter.booth_id
  WHERE pass.token = p_token
    AND pass.revoked_at IS NULL
    AND (pass.expires_at IS NULL OR pass.expires_at > now())
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.issue_credential_pass(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_credential_pass(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_credential_pass(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_credential_pass(text) TO anon, authenticated;
