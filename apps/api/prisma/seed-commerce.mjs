import { randomUUID } from 'node:crypto';
import pg from 'pg';

const target = new URL(process.env.DATABASE_URL);
if (
  !['127.0.0.1', 'localhost'].includes(target.hostname) ||
  target.searchParams.has('host')
)
  throw Error('Local commerce seed only.');
const missions = [
  'earth-orbit-circuit',
  'lunar-far-side-flyby',
  'mars-orbital-expedition',
  'saturn-rings-observatory',
];
// Slug, name, category, USD cents, options, mission indices, short and long copy, artwork.
const products = [
  [
    'flight-suit',
    'Passenger flight suit',
    'APPAREL',
    34900,
    'S|M|L|XL',
    '0123',
    'A tailored orbital silhouette.',
    'Contrast panels, a stand collar and an embroidered mission patch define this fictional passenger uniform.',
    'passenger-flight-suit',
  ],
  [
    'helmet',
    'Space helmet',
    'EQUIPMENT',
    23900,
    'Platinum|Violet',
    '01',
    'A sculptural display piece.',
    'A mirrored visor and violet accents echo the showroom collection. A decorative concept with no protective function.',
    'space-helmet',
  ],
  [
    'medical-kit',
    'Travel medical kit',
    'PERSONAL_CARE',
    5500,
    'Graphite',
    '23',
    'A compact organizer concept.',
    'A zippered display case with labelled compartments. No medicines, treatments or clinical equipment are included.',
    'medical-kit',
  ],
  [
    'gloves',
    'Aerospace gloves',
    'APPAREL',
    4200,
    'S|M|L',
    '12',
    'A contrast stitched pair.',
    'Panelled cuffs and a muted graphite finish complement the passenger collection.',
  ],
  [
    'footwear',
    'Flight footwear',
    'APPAREL',
    12800,
    'EU 38|EU 40|EU 42|EU 44',
    '02',
    'Low-profile travel styling.',
    'A monochrome upper with a violet heel detail inspired by the orbital lounge.',
  ],
  [
    'jacket',
    'ORVIA premium mission jacket',
    'APPAREL',
    19500,
    'S|M|L|XL',
    '123',
    'A commemorative outer layer.',
    'Tonal lining, a woven sleeve badge and an interior souvenir pocket recall the departure ceremony.',
  ],
  [
    'backpack',
    'Travel backpack',
    'EQUIPMENT',
    8900,
    'Black|Violet',
    '0123',
    'An organized cabin companion.',
    'A structured daypack concept with separate sections for personal items and keepsakes.',
  ],
  [
    'watch',
    'Space-inspired wristwatch',
    'ACCESSORIES',
    17900,
    'Silver|Midnight',
    '03',
    'An orbital dial in miniature.',
    'A constellation face and concentric dial markings evoke the changing night sky.',
  ],
  [
    'hygiene',
    'Personal hygiene kit',
    'PERSONAL_CARE',
    3200,
    'Pearl',
    '23',
    'A coordinated travel set.',
    'A fold-out pouch concept with matching containers and a small vanity mirror.',
  ],
  [
    'sleeping-bag',
    'Compact sleeping bag',
    'EQUIPMENT',
    11000,
    'Indigo',
    '23',
    'A stowable sleep accessory.',
    'A quilted wrap concept with a matching carry sleeve and constellation lining.',
  ],
  [
    'hydration',
    'Hydration pouch',
    'EQUIPMENT',
    2400,
    'Clear|Violet',
    '0123',
    'A translucent travel accessory.',
    'A flexible pouch concept with a colour-matched cap and a printed orbital motif.',
  ],
  [
    'meal',
    'Freeze-dried space meal',
    'NUTRITION',
    1850,
    'Garden rice|Tomato pasta',
    '123',
    'A fictional cabin menu.',
    'Explore two illustrated menu concepts from the simulated long-distance dining collection.',
  ],
  [
    'snacks',
    'Space snacks',
    'NUTRITION',
    950,
    'Berry|Cocoa',
    '0123',
    'A playful menu souvenir.',
    'A miniature snack collection inspired by the colours of the planets. No real food is supplied.',
  ],
  [
    'model',
    'Spacecraft scale model',
    'COLLECTIBLES',
    7900,
    'Display edition',
    '01',
    'A miniature for your desk.',
    'A stylized orbital passenger craft on a display stand with an engraved nameplate.',
  ],
  [
    'coin',
    'Mission commemorative coin',
    'COLLECTIBLES',
    3500,
    'Silver|Bronze',
    '0123',
    'A keepsake from the rings.',
    'An embossed ring motif and a numbered presentation sleeve commemorate the simulated journey.',
  ],
];
const db = new pg.Client({ connectionString: target.href });
await db.connect();
try {
  await db.query('BEGIN');
  const links = await db.query(
    'SELECT id,slug FROM missions WHERE slug=ANY($1) AND status=$2',
    [missions, 'SIMULATION'],
  );
  if (links.rowCount !== 4) throw Error('Seed the mission catalogue first.');
  for (const [
    slug,
    name,
    category,
    price,
    options,
    indices,
    summary,
    description,
    image,
  ] of products) {
    const kit = {
      hydration: 'hydration-kit',
      hygiene: 'personal-hygiene-kit',
      meal: 'space-meal-kit',
    }[slug];
    const images = image ? [image, image + '-v2'] : kit ? [kit] : [];
    await db.query(
      'INSERT INTO "Product" (slug,name,category,"priceMinor",summary,description,images,featured,essential) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING',
      [
        slug,
        name,
        category,
        price,
        summary,
        description,
        images,
        !!image,
        [
          'flight-suit',
          'backpack',
          'hygiene',
          'hydration',
          'medical-kit',
        ].includes(slug),
      ],
    );
    if (kit)
      await db.query(
        'UPDATE "Product" SET images=$2 WHERE slug=$1 AND cardinality(images)=0',
        [slug, images],
      );
    for (const i of indices)
      await db.query(
        'INSERT INTO "ProductMission" (slug,"missionId") VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [slug, links.rows.find((m) => m.slug === missions[i]).id],
      );
    for (const [i, label] of options.split('|').entries()) {
      const sku = 'ORB-' + slug.toUpperCase() + '-' + (i + 1);
      const stock =
        slug === 'model' || (slug === 'flight-suit' && i === 3) ? 0 : 12 + i;
      const inserted = await db.query(
        'INSERT INTO "Variant" (sku,slug,label,"onHand") VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [sku, slug, label, stock],
      );
      if (inserted.rowCount)
        await db.query(
          'INSERT INTO "StockMovement" (id,sku,action,delta) VALUES ($1,$2,$3,$4)',
          [randomUUID(), sku, 'OPENING', stock],
        );
    }
  }
  await db.query('COMMIT');
  console.log('Fictional commerce seed complete.');
} catch (error) {
  await db.query('ROLLBACK');
  throw error;
} finally {
  await db.end();
}
