-- Refine the synthetic Prime Minister Election to four party candidates and 100 ballots.
DO $$
DECLARE
  election_key constant text := 'prime-minister-election';
  state_names constant text[] := ARRAY[
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
    'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
    'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'NCT Delhi'
  ];
  previous_hash text := '8ed28ffe42699ec90780be2516dd4bab4d74a3dc812b2e96daea8d238096febe';
  block_hash text;
  voter_uuid uuid;
  candidate_key text;
  booth_key text;
  ballot_timestamp text;
  voter_hash text;
  data_text text;
  leaf_hashes text[] := ARRAY[]::text[];
  merkle_level text[];
  next_level text[];
  position integer;
  merkle_root text;
BEGIN
  DELETE FROM public.credential_passes
  WHERE voter_id IN (SELECT id FROM public.voters WHERE voter_id LIKE 'PMDEMO%');
  DELETE FROM public.votes
  WHERE candidate LIKE 'cand-pm-%'
     OR voter_id IN (SELECT id FROM public.voters WHERE voter_id LIKE 'PMDEMO%');
  DELETE FROM public.booth_voters
  WHERE voter_id IN (SELECT id::text FROM public.voters WHERE voter_id LIKE 'PMDEMO%');
  DELETE FROM public.voters WHERE voter_id LIKE 'PMDEMO%';
  DELETE FROM public.blocks
  WHERE data->'payload'->>'electionId' = election_key OR index = 1002;
  DELETE FROM public.candidates WHERE election_id = election_key;

  INSERT INTO public.candidates (id, election_id, name, party_name, party_symbol, age, qualification, manifesto, photo_url)
  VALUES
    ('cand-pm-bjp', election_key, 'CAND_PM_1', 'BJP', '🪷', 52, 'Synthetic candidate profile', 'Demonstration manifesto for election analytics', ''),
    ('cand-pm-inc', election_key, 'CAND_PM_2', 'INC', '✋', 49, 'Synthetic candidate profile', 'Demonstration manifesto for election analytics', ''),
    ('cand-pm-aap', election_key, 'CAND_PM_3', 'AAP', '🧹', 44, 'Synthetic candidate profile', 'Demonstration manifesto for election analytics', ''),
    ('cand-pm-tmc', election_key, 'CAND_PM_4', 'TMC', '🌿', 57, 'Synthetic candidate profile', 'Demonstration manifesto for election analytics', '');

  -- Synthetic party pattern: BJP 43, INC 31, AAP 15, TMC 11.
  FOR position IN 1..100 LOOP
    voter_uuid := ('10000000-0000-4000-8000-' || lpad(to_hex(position), 12, '0'))::uuid;
    booth_key := 'booth-pm-' || lpad((((position - 1) % 29) + 1)::text, 2, '0');
    ballot_timestamp := to_char(
      '2026-12-05T10:00:00Z'::timestamptz + ((position - 1) * interval '3 minutes'),
      'YYYY-MM-DD"T"HH24:MI:SS"Z"'
    );
    candidate_key := CASE
      WHEN position <= 43 THEN 'cand-pm-bjp'
      WHEN position <= 74 THEN 'cand-pm-inc'
      WHEN position <= 89 THEN 'cand-pm-aap'
      ELSE 'cand-pm-tmc'
    END;

    INSERT INTO public.voters (id, name, location, voter_id, fingerprint_template, has_voted, created_at)
    VALUES (
      voter_uuid, 'PM_DEMO_VOTER_' || lpad(position::text, 3, '0'),
      state_names[((position - 1) % 29) + 1], 'PMDEMO' || lpad(position::text, 3, '0'),
      NULL, true, ballot_timestamp::timestamptz
    );
    INSERT INTO public.booth_voters (voter_id, booth_id) VALUES (voter_uuid::text, booth_key);

    voter_hash := encode(digest(voter_uuid::text, 'sha256'), 'hex');
    data_text := format(
      '{"payload":{"boothId":"%s","candidateId":"%s","electionId":"%s","timestamp":"%s","voterHash":"%s","voterId":"%s"},"type":"vote"}',
      booth_key, candidate_key, election_key, ballot_timestamp, voter_hash, voter_uuid::text
    );
    block_hash := encode(digest((position + 1)::text || ballot_timestamp || data_text || previous_hash || '0', 'sha256'), 'hex');
    INSERT INTO public.blocks (index, timestamp, data, previous_hash, hash, nonce)
    VALUES (position + 1, ballot_timestamp::timestamptz, data_text::jsonb, previous_hash, block_hash, 0);
    INSERT INTO public.votes (id, voter_id, candidate, block_hash, created_at)
    VALUES (
      ('20000000-0000-4000-8000-' || lpad(to_hex(position), 12, '0'))::uuid,
      voter_uuid, candidate_key, block_hash, ballot_timestamp::timestamptz
    );
    leaf_hashes := array_append(leaf_hashes, block_hash);
    previous_hash := block_hash;
  END LOOP;

  -- Re-chain the pre-existing non-PM ballot after the new simulation blocks.
  ballot_timestamp := '2026-12-06T13:24:06Z';
  voter_uuid := '43f36a23-23a5-4b5d-96b7-34339a38e141';
  voter_hash := '5a2801165c1c71e66d2c376441d5ccfaad52436b13e1c1656a01c566b5ff2587';
  data_text := format(
    '{"payload":{"boothId":"booth-delhi-01","candidateId":"cand-002","electionId":"elec-005","timestamp":"%s","voterHash":"%s","voterId":"%s"},"type":"vote"}',
    ballot_timestamp, voter_hash, voter_uuid::text
  );
  block_hash := encode(digest('102' || ballot_timestamp || data_text || previous_hash || '686426', 'sha256'), 'hex');
  INSERT INTO public.blocks (index, timestamp, data, previous_hash, hash, nonce)
  VALUES (102, ballot_timestamp::timestamptz, data_text::jsonb, previous_hash, block_hash, 686426);

  merkle_level := leaf_hashes;
  WHILE array_length(merkle_level, 1) > 1 LOOP
    next_level := ARRAY[]::text[];
    position := 1;
    WHILE position <= array_length(merkle_level, 1) LOOP
      next_level := array_append(next_level, encode(digest(merkle_level[position] || COALESCE(merkle_level[position + 1], merkle_level[position]), 'sha256'), 'hex'));
      position := position + 2;
    END LOOP;
    merkle_level := next_level;
  END LOOP;
  merkle_root := merkle_level[1];

  UPDATE public.elections
  SET winner_candidate_id = 'cand-pm-bjp',
      winner_name = 'CAND_PM_1',
      winner_vote_count = 43,
      total_votes = 100,
      result_merkle_root = merkle_root,
      results_published_at = now()
  WHERE id = election_key;
END $$;
