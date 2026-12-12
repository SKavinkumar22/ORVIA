BEGIN;
ALTER TABLE "destinations" ADD COLUMN "passengerVisible" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "destinations_passengerVisible_featured_name_idx"
  ON "destinations" ("passengerVisible", "featured", "name");

UPDATE "destinations" SET "passengerVisible" = true
WHERE slug IN ('earth-orbit', 'moon', 'mars', 'saturn');

INSERT INTO "destinations" (
  id, slug, name, category, description, "radiusKm", "gravityMs2", atmosphere, temperature,
  "referenceDistanceKm", "distanceBasis", "scienceSources", "simulatedDurationHours",
  experiences, status, featured, "passengerVisible", "updatedAt"
) VALUES (
  '6667f3ec-ee78-4bff-8d11-224a3de3590c', 'europa', 'Europa', 'MOON',
  'Europa’s fractured ice covers a probable saltwater ocean beneath the surface.',
  1560.8, 1.315, 'Extremely tenuous oxygen atmosphere', 'About −160 °C (surface reference)',
  671100, 'Mean orbital distance from Jupiter',
  ARRAY['https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/',
        'https://www.jpl.nasa.gov/press-kits/europa-clipper/quick-facts/',
        'https://europa.nasa.gov/system/downloadable_items/56_ES_2012_Report_-_Final_-_20120502.pdf',
        'https://ntrs.nasa.gov/api/citations/20160006105/downloads/20160006105.pdf'],
  17520, ARRAY['Remote observation of ice fractures', 'Jovian radiation briefing'],
  'CONCEPT', false, true, NOW()
) ON CONFLICT (slug) DO UPDATE SET "passengerVisible" = true;

COMMIT;
