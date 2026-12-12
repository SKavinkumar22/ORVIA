import pg from 'pg';

const layouts = [
  ['aura-01', 'Orbital pressure cabin', 3, 6],
  ['selene-02', 'Lunar transfer cabin', 2, 8],
  ['ares-03', 'Protected habitation compartments', 4, 8],
  ['helios-04', 'Shielded observation cabin', 2, 4],
  ['infinity-05', 'Modular expedition habitat', 4, 16],
];

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for the approved seed target.');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query('BEGIN');
  for (const [slug, name, columns, size] of layouts) {
    const exists = await client.query('SELECT id FROM spacecraft WHERE slug = $1', [slug]);
    if (!exists.rowCount) throw Error('Missing spacecraft: ' + slug);
    await client.query(`
      INSERT INTO cabin_configurations ("spacecraftId", name, columns, "sectionSize")
      VALUES ($1, $2, $3, $4)
      ON CONFLICT ("spacecraftId") DO NOTHING
    `, [exists.rows[0].id, name, columns, size]);
  }
  await client.query('COMMIT');
  console.log('Cabin configurations available for all five spacecraft.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Cabin seed failed.', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
