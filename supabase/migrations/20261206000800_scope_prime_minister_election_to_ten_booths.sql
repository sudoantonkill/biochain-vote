-- The compact Prime Minister Election simulation is intentionally limited to
-- its ten dedicated booths; remove a legacy cross-election mapping.
DELETE FROM public.booth_elections
WHERE election_id = 'prime-minister-election'
  AND booth_id NOT IN (
    'booth-pm-01','booth-pm-02','booth-pm-03','booth-pm-04','booth-pm-05',
    'booth-pm-06','booth-pm-07','booth-pm-08','booth-pm-09','booth-pm-10'
  );
