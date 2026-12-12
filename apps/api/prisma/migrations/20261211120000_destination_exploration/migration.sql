BEGIN;

-- Public catalog visibility is independent of mission status and departure availability.
-- Keep the five approved experiences featured and publish the other five for exploration.
UPDATE "destinations"
SET "passengerVisible" = true,
    featured = slug IN ('earth-orbit', 'moon', 'mars', 'saturn', 'europa')
WHERE slug IN (
  'earth-orbit', 'moon', 'mars', 'saturn', 'europa',
  'mercury', 'venus', 'jupiter', 'uranus', 'neptune'
);

COMMIT;
