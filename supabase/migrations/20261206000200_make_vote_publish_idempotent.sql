-- The application publishes a block hash as the durable vote identity.  Make
-- that identity a true unique constraint so PostgREST can use it as the
-- upsert conflict target and a re-publish is safe.
DROP INDEX IF EXISTS public.votes_block_hash_key;

ALTER TABLE public.votes
  ADD CONSTRAINT votes_block_hash_key UNIQUE (block_hash);
