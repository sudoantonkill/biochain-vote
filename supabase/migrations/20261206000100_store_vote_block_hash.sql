-- votes.id is UUID in the existing database, while a blockchain block hash is
-- a 64-character SHA-256 string. Keep both identifiers without coercing the
-- hash into an invalid UUID.
ALTER TABLE public.votes
  ADD COLUMN IF NOT EXISTS block_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS votes_block_hash_key
  ON public.votes (block_hash)
  WHERE block_hash IS NOT NULL;
