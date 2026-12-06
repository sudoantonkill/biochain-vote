-- Synthetic demonstration data only. This is not an official election record.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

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
  party_names constant text[] := ARRAY['BJP', 'INC', 'AAP', 'TMC'];
  party_symbols constant text[] := ARRAY['🪷', '✋', '🧹', '🌿'];
  previous_hash text := '8ed28ffe42699ec90780be2516dd4bab4d74a3dc812b2e96daea8d238096febe';
  block_hash text;
  voter_uuid uuid;
  candidate_key text;
  booth_key text;
  ballot_timestamp text;
  voter_hash text;
  data_text text;
  data_json jsonb;
  leaf_hashes text[] := ARRAY[]::text[];
  merkle_level text[];
  next_level text[];
  position integer;
  winner_root text;
BEGIN
  -- Credential passes must be removed before their synthetic GPT voters.
  DELETE FROM public.credential_passes
  WHERE voter_id IN (
    SELECT id FROM public.voters WHERE voter_id LIKE 'GPTCHECK%'
  );

  DELETE FROM public.votes
  WHERE candidate LIKE 'gpt-check-candidate-%'
     OR voter_id IN (SELECT id FROM public.voters WHERE voter_id LIKE 'GPTCHECK%');

  DELETE FROM public.booth_voters
  WHERE booth_id = 'gpt-check-booth'
     OR voter_id IN (SELECT id::text FROM public.voters WHERE voter_id LIKE 'GPTCHECK%');

  DELETE FROM public.booth_elections
  WHERE election_id = 'gpt-check-election' OR booth_id = 'gpt-check-booth';

  DELETE FROM public.blocks
  WHERE data->'payload'->>'electionId' = 'gpt-check-election'
     OR index = 102;

  DELETE FROM public.candidates WHERE election_id = 'gpt-check-election';
  DELETE FROM public.elections WHERE id = 'gpt-check-election';
  DELETE FROM public.booths WHERE id = 'gpt-check-booth';
  DELETE FROM public.voters WHERE voter_id LIKE 'GPTCHECK%';

  -- Make this migration safe to re-run in an emergency test environment.
  DELETE FROM public.votes
  WHERE candidate LIKE 'cand-pm-%'
     OR voter_id IN (SELECT id FROM public.voters WHERE voter_id LIKE 'PMDEMO%');
  DELETE FROM public.booth_voters
  WHERE booth_id LIKE 'booth-pm-%'
     OR voter_id IN (SELECT id::text FROM public.voters WHERE voter_id LIKE 'PMDEMO%');
  DELETE FROM public.booth_elections WHERE election_id = election_key OR booth_id LIKE 'booth-pm-%';
  DELETE FROM public.blocks WHERE data->'payload'->>'electionId' = election_key;
  DELETE FROM public.candidates WHERE election_id = election_key;
  DELETE FROM public.elections WHERE id = election_key;
  DELETE FROM public.booths WHERE id LIKE 'booth-pm-%';
  DELETE FROM public.voters WHERE voter_id LIKE 'PMDEMO%';

  INSERT INTO public.elections (
    id, title, description, type, status, start_date, end_date, constituency, state, created_at
  ) VALUES (
    election_key,
    'Prime Minister Election',
    'Synthetic demonstration election for BioChain analytics. It is not an official election result.',
    'lok-sabha', 'completed',
    '2026-12-01T08:00:00Z', '2026-12-05T18:00:00Z', 'National', 'India', now()
  );

  FOR position IN 1..29 LOOP
    booth_key := 'booth-pm-' || lpad(position::text, 2, '0');
    INSERT INTO public.booths (id, name, constituency)
    VALUES (booth_key, state_names[position] || ' State Booth', state_names[position]);
    INSERT INTO public.booth_elections (id, booth_id, election_id)
    VALUES (booth_key || ':' || election_key, booth_key, election_key);
  END LOOP;

  FOR position IN 1..100 LOOP
    INSERT INTO public.candidates (
      id, election_id, name, party_name, party_symbol, age, qualification, manifesto, photo_url
    ) VALUES (
      'cand-pm-' || lpad(position::text, 3, '0'),
      election_key,
      'CAND_PM_' || position,
      party_names[CASE WHEN position <= 40 THEN 1 WHEN position <= 70 THEN 2 WHEN position <= 85 THEN 3 ELSE 4 END],
      party_symbols[CASE WHEN position <= 40 THEN 1 WHEN position <= 70 THEN 2 WHEN position <= 85 THEN 3 ELSE 4 END],
      30 + (position % 31),
      'Synthetic candidate profile',
      'Demonstration manifesto for election analytics',
      ''
    );
  END LOOP;

  -- Party totals: BJP 430, INC 310, AAP 150, TMC 110.
  -- Leading candidates receive a realistic concentration of party support.
  FOR position IN 1..1000 LOOP
    voter_uuid := ('10000000-0000-4000-8000-' || lpad(to_hex(position), 12, '0'))::uuid;
    booth_key := 'booth-pm-' || lpad((((position - 1) % 29) + 1)::text, 2, '0');
    ballot_timestamp := to_char(
      '2026-12-05T08:00:00Z'::timestamptz + ((position - 1) * interval '35 seconds'),
      'YYYY-MM-DD"T"HH24:MI:SS"Z"'
    );

    candidate_key := CASE
      WHEN position <= 90 THEN 'cand-pm-001'
      WHEN position <= 135 THEN 'cand-pm-002'
      WHEN position <= 430 THEN 'cand-pm-' || lpad((3 + ((position - 136) % 38))::text, 3, '0')
      WHEN position <= 500 THEN 'cand-pm-041'
      WHEN position <= 538 THEN 'cand-pm-042'
      WHEN position <= 740 THEN 'cand-pm-' || lpad((43 + ((position - 539) % 28))::text, 3, '0')
      WHEN position <= 785 THEN 'cand-pm-071'
      WHEN position <= 805 THEN 'cand-pm-072'
      WHEN position <= 890 THEN 'cand-pm-' || lpad((73 + ((position - 806) % 13))::text, 3, '0')
      WHEN position <= 925 THEN 'cand-pm-086'
      WHEN position <= 940 THEN 'cand-pm-087'
      ELSE 'cand-pm-' || lpad((88 + ((position - 941) % 13))::text, 3, '0')
    END;

    INSERT INTO public.voters (id, name, location, voter_id, fingerprint_template, has_voted, created_at)
    VALUES (
      voter_uuid,
      'PM_DEMO_VOTER_' || lpad(position::text, 4, '0'),
      state_names[((position - 1) % 29) + 1],
      'PMDEMO' || lpad(position::text, 4, '0'),
      NULL,
      true,
      ballot_timestamp::timestamptz
    );
    INSERT INTO public.booth_voters (voter_id, booth_id) VALUES (voter_uuid::text, booth_key);

    voter_hash := encode(digest(voter_uuid::text, 'sha256'), 'hex');
    data_text := format(
      '{"payload":{"boothId":"%s","candidateId":"%s","electionId":"%s","timestamp":"%s","voterHash":"%s","voterId":"%s"},"type":"vote"}',
      booth_key, candidate_key, election_key, ballot_timestamp, voter_hash, voter_uuid::text
    );
    data_json := data_text::jsonb;
    block_hash := encode(digest((position + 1)::text || ballot_timestamp || data_text || previous_hash || '0', 'sha256'), 'hex');

    INSERT INTO public.blocks (index, timestamp, data, previous_hash, hash, nonce)
    VALUES (position + 1, ballot_timestamp::timestamptz, data_json, previous_hash, block_hash, 0);
    INSERT INTO public.votes (id, voter_id, candidate, block_hash, created_at)
    VALUES (
      ('20000000-0000-4000-8000-' || lpad(to_hex(position), 12, '0'))::uuid,
      voter_uuid, candidate_key, block_hash, ballot_timestamp::timestamptz
    );

    leaf_hashes := array_append(leaf_hashes, block_hash);
    previous_hash := block_hash;
  END LOOP;

  -- Preserve the pre-existing non-GPT vote as a valid final ledger block.
  ballot_timestamp := '2026-12-06T13:24:06Z';
  voter_uuid := '43f36a23-23a5-4b5d-96b7-34339a38e141';
  voter_hash := '5a2801165c1c71e66d2c376441d5ccfaad52436b13e1c1656a01c566b5ff2587';
  data_text := format(
    '{"payload":{"boothId":"booth-delhi-01","candidateId":"cand-002","electionId":"elec-005","timestamp":"%s","voterHash":"%s","voterId":"%s"},"type":"vote"}',
    ballot_timestamp, voter_hash, voter_uuid::text
  );
  block_hash := encode(digest('1002' || ballot_timestamp || data_text || previous_hash || '686426', 'sha256'), 'hex');
  INSERT INTO public.blocks (index, timestamp, data, previous_hash, hash, nonce)
  VALUES (1002, ballot_timestamp::timestamptz, data_text::jsonb, previous_hash, block_hash, 686426);

  -- Calculate the election-scoped Merkle root from the 1,000 PM ballot hashes.
  merkle_level := leaf_hashes;
  WHILE array_length(merkle_level, 1) > 1 LOOP
    next_level := ARRAY[]::text[];
    position := 1;
    WHILE position <= array_length(merkle_level, 1) LOOP
      next_level := array_append(
        next_level,
        encode(digest(merkle_level[position] || COALESCE(merkle_level[position + 1], merkle_level[position]), 'sha256'), 'hex')
      );
      position := position + 2;
    END LOOP;
    merkle_level := next_level;
  END LOOP;
  winner_root := merkle_level[1];

  UPDATE public.elections
  SET winner_candidate_id = 'cand-pm-001',
      winner_name = 'CAND_PM_1',
      winner_vote_count = 90,
      total_votes = 1000,
      result_merkle_root = winner_root,
      results_published_at = now()
  WHERE id = election_key;
END $$;
