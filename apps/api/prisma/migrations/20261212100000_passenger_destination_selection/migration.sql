BEGIN;

-- Keep the full internal catalog and its mission relationships.
UPDATE "destinations"
SET "passengerVisible" = slug IN ('earth-orbit', 'moon', 'mars', 'saturn', 'europa')
WHERE "passengerVisible" IS DISTINCT FROM
  (slug IN ('earth-orbit', 'moon', 'mars', 'saturn', 'europa'));

COMMIT;
