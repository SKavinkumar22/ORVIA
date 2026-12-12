import { Client } from 'pg';

const fixture = process.argv[2];
const target = new URL(process.env.ORVIA_REDESIGN_TEST_DB ?? 'postgresql://postgres@127.0.0.1:55437/orvia_phase6_deploy');
if (target.hostname !== '127.0.0.1' || target.port !== '55437' || !['/orvia_phase6_deploy', '/orvia_party_browser'].includes(target.pathname)) {
  throw Error('Fixture aging requires the isolated browser database.');
}
const client = new Client({ connectionString: target.href });
try {
  await client.connect();
  const result = await client.query(`
    UPDATE reservations r
    SET "createdAt" = now() - interval '11 minutes', "expiresAt" = now() - interval '1 minute'
    FROM users u
    WHERE r.id = $1 AND u.id = r."userId" AND r.status = 'HELD'
      AND u.email LIKE 'orvia.reservation.%@example.test'
  `, [fixture]);
  if (result.rowCount !== 1) throw Error('Expected one isolated fixture hold.');
} finally {
  await client.end();
}
