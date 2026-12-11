import { randomUUID } from 'node:crypto';
import pg from 'pg';

const sourceIndex = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';
const records = [
  [
    "earth-orbit",
    "Earth Orbit",
    "ORBIT",
    "Low Earth orbit provides a vantage point on cloud systems, continents and the day–night boundary.",
    6378,
    9.8,
    "Earth: nitrogen and oxygen dominate near the surface. Conditions at orbital altitude are much more rarefied.",
    "15 °C mean at Earth’s surface",
    400,
    "Illustrative orbit altitude above Earth’s surface",
    6,
    [
      "Earth observation",
      "Orbital cabin orientation"
    ],
    true
  ],
  [
    "moon",
    "Moon",
    "MOON",
    "Earth’s natural satellite has dark basaltic plains and older, heavily cratered highlands.",
    1737.5,
    1.6,
    "Extremely thin exosphere.",
    "−20 °C mean; surface temperatures vary greatly",
    384000,
    "Rounded mean Earth–Moon centre-to-centre distance",
    72,
    [
      "Lunar terrain survey",
      "South polar flyover"
    ],
    true
  ],
  [
    "mars",
    "Mars",
    "TERRESTRIAL",
    "A rocky world with extensive canyons, large volcanoes and iron-rich surface dust.",
    3396,
    3.7,
    "Thin atmosphere dominated by carbon dioxide.",
    "−65 °C mean",
    228000000,
    "Reference orbital distance from the Sun",
    4320,
    [
      "Valles Marineris survey",
      "Martian habitat walkthrough"
    ],
    true
  ],
  [
    "mercury",
    "Mercury",
    "TERRESTRIAL",
    "The innermost planet has an ancient, heavily cratered surface and an unusually large metallic core.",
    2439.5,
    3.7,
    "Tenuous exosphere; no substantial atmosphere.",
    "167 °C mean; large day–night variation",
    57900000,
    "Reference orbital distance from the Sun",
    2160,
    [
      "Crater mapping flyover",
      "Terminator observation"
    ],
    false
  ],
  [
    "venus",
    "Venus",
    "TERRESTRIAL",
    "A rocky planet with a thick atmosphere and persistent clouds that obscure the surface in visible light.",
    6052,
    8.9,
    "Carbon dioxide dominates; the cloud decks contain sulfuric acid droplets.",
    "464 °C mean surface temperature",
    108200000,
    "Reference orbital distance from the Sun",
    2880,
    [
      "Cloud-deck observation",
      "Radar terrain briefing"
    ],
    false
  ],
  [
    "jupiter",
    "Jupiter",
    "GAS_GIANT",
    "The largest planet has prominent atmospheric bands and long-lived storms, including the Great Red Spot.",
    71492,
    23.1,
    "Hydrogen and helium dominate; there is no solid surface.",
    "−110 °C reference atmospheric temperature",
    778500000,
    "Reference orbital distance from the Sun",
    17520,
    [
      "Storm observation",
      "Jovian system survey"
    ],
    false
  ],
  [
    "saturn",
    "Saturn",
    "GAS_GIANT",
    "A gas giant surrounded by broad rings composed largely of water ice.",
    60268,
    9,
    "Hydrogen and helium dominate; there is no solid surface.",
    "−140 °C reference atmospheric temperature",
    1432000000,
    "Reference orbital distance from the Sun",
    26280,
    [
      "Ring-plane observation",
      "Outer system navigation briefing"
    ],
    true
  ],
  [
    "uranus",
    "Uranus",
    "ICE_GIANT",
    "This ice giant rotates with a large axial tilt, leading to unusual seasonal illumination.",
    25559,
    8.7,
    "Mostly hydrogen and helium with methane, which absorbs red light.",
    "−195 °C reference atmospheric temperature",
    2867000000,
    "Reference orbital distance from the Sun",
    43800,
    [
      "Inclined orbit survey",
      "Atmospheric composition briefing"
    ],
    false
  ],
  [
    "neptune",
    "Neptune",
    "ICE_GIANT",
    "The outermost major planet has a dynamic atmosphere with strong winds and transient storms.",
    24764,
    11,
    "Hydrogen and helium dominate, with methane present.",
    "−200 °C reference atmospheric temperature",
    4515000000,
    "Reference orbital distance from the Sun",
    61320,
    [
      "Outer system flyby",
      "Storm tracking simulation"
    ],
    false
  ]
];

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL explicitly before seeding destinations.');

const photos = {
  'earth-orbit': 'earth-photo',
  moon: 'moon-map',
  mars: 'mars-photo',
  mercury: 'mercury-photo',
  venus: 'venus-photo',
  jupiter: 'jupiter-photo',
  saturn: 'saturn-photo',
  uranus: 'uranus-photo',
  neptune: 'neptune-photo',
};
const textures = { 'earth-orbit': 'earth-map', moon: 'moon-map' };
const mediaPath = (file) => file ? `/media/explorer/${file}.webp` : null;

const client = new pg.Client({ connectionString });

try {
  await client.connect();
  await client.query('BEGIN');
  for (const record of records) {
    const [
      slug, name, category, description, radiusKm, gravityMs2, atmosphere, temperature,
      distance, basis, duration, experiences, featured,
    ] = record;
    const body = slug === 'earth-orbit' ? 'earth' : slug;
    await client.query(`
      INSERT INTO destinations (
        id, slug, name, category, description, "radiusKm", "gravityMs2", atmosphere,
        temperature, "referenceDistanceKm", "distanceBasis", "scienceSources",
        "simulatedDurationHours", experiences, status, featured, "photoPath", "texturePath", "updatedAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
      ON CONFLICT (slug) DO NOTHING
    `, [
      randomUUID(), slug, name, category, description, radiusKm, gravityMs2, atmosphere,
      temperature, distance, basis, [sourceIndex, sourceIndex + body + 'fact.html'],
      duration, experiences, featured ? 'SIMULATION' : 'CONCEPT', featured,
      mediaPath(photos[slug]), mediaPath(textures[slug]),
    ]);
  }
  await client.query('COMMIT');
  console.log('Destination seed completed.');
} catch {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Destination seed failed. Check database access and apply the destination migration first.');
  process.exitCode = 1;
} finally {
  await client.end();
}
