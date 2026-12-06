-- Durable, presentation-ready result summary for completed elections.
-- The election-specific Merkle root commits to every vote counted in the
-- published outcome without exposing individual voter identities here.
ALTER TABLE public.elections
  ADD COLUMN IF NOT EXISTS winner_candidate_id text,
  ADD COLUMN IF NOT EXISTS winner_name text,
  ADD COLUMN IF NOT EXISTS winner_vote_count integer,
  ADD COLUMN IF NOT EXISTS total_votes integer,
  ADD COLUMN IF NOT EXISTS result_merkle_root text,
  ADD COLUMN IF NOT EXISTS results_published_at timestamp with time zone;
