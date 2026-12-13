import { randomUUID } from 'node:crypto';
import pg from 'pg';

const fleet = [
  ['aura-01', 'AURA-01', 'Earth orbital transportation', 24, 4, 'Compact pressurized orbital passenger vehicle.',
    'Chemical maneuvering thrusters', 'Body-mounted solar arrays and batteries', 'Ground relay and short-range docking communications', 'Contoured restraint seats and a shielded observation window'],
  ['selene-02', 'SELENE-02', 'Lunar transportation', 36, 6, 'Lunar transfer vehicle with extended-duration life support.',
    'Restartable chemical transfer stage concept', 'Deployable solar arrays and batteries', 'Directional lunar relay and ground tracking', 'Stowable sleeping restraints and a private hygiene compartment'],
  ['ares-03', 'ARES-03', 'Mars expedition', 60, 12, 'Interplanetary transport with protected habitation compartments.',
    'Staged chemical transfer propulsion concept', 'Deployable solar arrays with backup power', 'High-gain radio and delayed ground messaging', 'Individual sleep berths and a shielded common compartment'],
  ['helios-04', 'HELIOS-04', 'Inner solar system exploration', 48, 10, 'Thermally shielded spacecraft for remote planetary observation.',
    'Chemical transfer and attitude-control propulsion', 'Sun-tracking arrays behind thermal protection', 'High-gain radio and autonomous telemetry', 'Shielded berths and remote optical observation stations'],
  ['infinity-05', 'INFINITY-05', 'Outer solar system exploration', 120, 24, 'Modular deep-space expedition concept for remote observation.',
    'Staged transfer propulsion concept', 'Long-duration power modules with independent backup', 'Directional deep-space radio and stored telemetry', 'Modular sleep compartments and shielded digital observation stations'],
];

const classes = [
  ['explorer', 'Explorer Class', 'Contoured restraint seat or shared berth', 'Personal reading light and privacy screen', 'Scheduled shared observation', 'Mission-adapted meal service', 'Shared crew assistance', 'Individual secured locker', 25_000_000],
  ['business-orbital', 'Business Orbital Class', 'Adjustable restraint seat or semi-private berth', 'Retractable divider', 'Priority shared observation', 'Expanded meal choices', 'Scheduled concierge assistance', 'Expanded secured locker', 45_000_000],
  ['first', 'First Class', 'Personal restraint seat or enclosed berth', 'Screened personal compartment', 'Reserved observation sessions', 'Personalized meal selections', 'Assigned concierge contact', 'Dedicated cargo allowance within mission limits', 75_000_000],
  ['elite-suite', 'Elite Suite', 'Private pressurized compartment with configurable restraints', 'Private compartment between mission activities', 'Dedicated remote observation display', 'Tailored onboard hospitality', 'Priority private concierge', 'Secured compartment storage', 125_000_000],
  ['sovereign-private-suite', 'Sovereign Private Suite', 'Enclosed cabin with private seating and accessible communications', 'Highest privacy available within crew access requirements', 'Scheduled private viewing and remote feeds', 'Individual hospitality planning', 'Dedicated concierge contact', 'Compartment storage with secured baggage fixtures', 250_000_000],
];

const orbitalAccommodation = [
  'Contoured restraint seat in the shared pressurized cabin.',
  'Adjustable restraint seat with additional working space and a retractable divider.',
  'Individual seat module with a privacy partition and dedicated observation session.',
  'Private short-duration compartment with configurable restraints and a remote observation display.',
  'Enclosed short-duration cabin with private seating, secured stowage and crew communications.',
];

const missionOrientation = [
  'Review the short-duration restraint procedures and observation window schedule.',
  'Review the lunar transfer briefing and practice using the sleeping restraints.',
  'Review the long-duration habitat briefing and protected-refuge procedures.',
  'Review the thermally protected cabin briefing and remote observation procedures.',
  'Review the long-duration equipment briefing and simulated delayed communications protocol.',
];

const missions = [
  ['earth-orbit', 'Earth Orbit Circuit', 0, 6, 'SIMULATION', 'Low Earth orbit observation and a simulated return sequence.', [[0, 12], [1, 6], [2, 3], [3, 2], [4, 1]]],
  ['moon', 'Lunar Far-Side Flyby', 1, 72, 'SIMULATION', 'Lunar flyby with remote far-side observation and an Earth-return preview.', [[0, 22], [1, 10], [2, 4]]],
  ['mars', 'Mars Orbital Expedition', 2, 4320, 'SIMULATION', 'Long-duration transfer and orbital reconnaissance.', [[0, 32], [1, 16], [2, 8], [3, 4]]],
  ['mercury', 'Mercury Remote Survey', 3, 2160, 'CONCEPT', 'Remote flyby observation from a thermally protected compartment.', [[0, 32], [1, 16]]],
  ['venus', 'Venus Cloud Observatory', 3, 2880, 'CONCEPT', 'High-altitude observation by remote instruments during a flyby.', [[0, 32], [1, 16]]],
  ['jupiter', 'Jupiter Distant Flyby', 4, 17520, 'CONCEPT', 'Remote Jovian atmospheric observation from a fictional stand-off trajectory.', [[0, 72], [1, 32], [2, 16]]],
  ['saturn', 'Saturn Rings Observatory', 4, 26280, 'SIMULATION', 'A simulated stand-off flyby with remote views of Saturn’s rings.', [[0, 72], [1, 32], [2, 16]]],
  ['uranus', 'Uranus Remote Survey', 4, 43800, 'CONCEPT', 'Distant observation of the atmosphere and rings through remote instruments.', [[0, 72], [1, 32], [2, 16]]],
  ['neptune', 'Neptune Remote Survey', 4, 61320, 'CONCEPT', 'Remote observation of Neptune’s cloud bands and surrounding system.', [[0, 72], [1, 32], [2, 16]]],
  ['europa', 'Europa Ice-Shell Flyby', 4, 17520, 'CONCEPT', 'Remote observation of Europa’s fractured ice during a fictional stand-off flyby.', [[0, 72], [1, 32], [2, 16]]],
];

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for the seed process.');
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

// Table and column names come from the seed definitions below. All record values are parameters.
async function insert(table, record, conflict, timestamps = false) {
  const columns = Object.keys(record).map(name => `"${name}"`);
  const values = Object.values(record);
  const parameters = values.map((_, index) => `$${index + 1}`);
  await db.query(
    `INSERT INTO "${table}" (${columns.join(', ')}${timestamps ? ', "updatedAt"' : ''}) VALUES
    (${parameters.join(', ')}${timestamps ? ', NOW()' : ''}) ON CONFLICT (${conflict}) DO NOTHING`,
    values,
  );
}

async function idFor(table, slug) {
  const { rows } = await db.query(`SELECT id FROM "${table}" WHERE slug = $1`, [slug]);
  if (!rows.length) throw new Error(`Missing ${table} record for ${slug}.`);
  return rows[0].id;
}

try {
  await db.connect();
  await db.query('BEGIN');
  const craftIds = [];
  for (const [slug, name, category, passengerCapacity, crewCapacity, description, propulsion, power, communications, accommodation] of fleet) {
    await insert('spacecraft', { id: randomUUID(), slug, name, category, description, passengerCapacity, crewCapacity }, 'slug', true);
    const spacecraftId = await idFor('spacecraft', slug);
    craftIds.push(spacecraftId);
    const specifications = {
      Propulsion: propulsion,
      Power: power,
      Communications: communications,
      Structure: 'Metallic pressure vessel, composite secondary structures and mission-specific thermal shielding.',
      'Safety concept': passengerCapacity >= 48
        ? 'Environmental monitoring, emergency breathing equipment and a crew refuge concept with water storage around its walls for additional shielding.'
        : 'Redundant environmental monitoring, emergency breathing equipment and a pressure-isolated crew refuge concept.',
    };
    for (const [label, detail] of Object.entries(specifications)) {
      await insert('spacecraft_specifications', { spacecraftId, label, detail }, '"spacecraftId", label');
    }
    const facilities = {
      Accommodation: accommodation,
      'Life support': 'Pressurized cabins with air revitalization, water storage and environmental monitoring concepts.',
      'Docking interface': 'Sealed crew transfer hatch with pressure isolation.',
    };
    for (const [label, detail] of Object.entries(facilities)) {
      await insert('spacecraft_facilities', { spacecraftId, label, detail }, '"spacecraftId", label');
    }
  }

  const classIds = [];
  for (const [index, [slug, name, accommodation, privacy, observation, hospitality, concierge, storage]] of classes.entries()) {
    await insert('travel_classes', { id: randomUUID(), slug, name, rank: index + 1, accommodation, privacy, observation, hospitality, concierge, storage }, 'slug', true);
    classIds.push(await idFor('travel_classes', slug));
  }

  for (const [index, [destination, name, craft, hours, status, description, allocations]] of missions.entries()) {
    const slug = name.toLowerCase().replaceAll(' ', '-');
    const destinationId = await idFor('destinations', destination);
    const spacecraftId = craftIds[craft];
    await insert('missions', { id: randomUUID(), slug, name, description, destinationId, spacecraftId, status }, 'slug', true);
    const missionId = await idFor('missions', slug);
    await insert('mission_requirements', { missionId, code: 'training-preview', detail: missionOrientation[craft] }, '"missionId", code');
    for (const [position, title, detail] of [
      [1, 'Predeparture orientation', 'Review cabin procedures and secure personal equipment.'],
      [2, 'Transfer and observation', description],
      [3, 'Simulation debrief', 'Review the expedition timeline and observation highlights.'],
    ]) {
      await insert('mission_itinerary', { missionId, position, title, detail }, '"missionId", position');
    }
    for (const [tier] of allocations) {
      const accommodation = craft === 0 ? orbitalAccommodation[tier] : classes[tier][2];
      await insert('mission_classes', { missionId, travelClassId: classIds[tier], accommodation }, '"missionId", "travelClassId"');
    }
    for (const [slot, departureStatus] of (status === 'CONCEPT' ? ['UNAVAILABLE'] : ['SCHEDULED', 'CANCELLED']).entries()) {
      const departureAt = new Date(Date.UTC(2027, 5 + slot, 12 + index, 10));
      const durationMinutes = hours * 60;
      const arrivalAt = new Date(departureAt.getTime() + durationMinutes * 60_000);
      const passengerCapacity = fleet[craft][3];
      await insert('mission_departures', { id: randomUUID(), missionId, spacecraftId, passengerCapacity, departureAt, arrivalAt, durationMinutes, status: departureStatus, currency: 'USD' }, '"missionId", "departureAt"', true);
      const { rows: [departure] } = await db.query('SELECT id FROM mission_departures WHERE "missionId" = $1 AND "departureAt" = $2', [missionId, departureAt]);
      const departureId = departure.id;
      await insert('departure_requirements', { departureId, code: 'briefing', detail: 'Review the assigned spacecraft’s simulated cabin and emergency briefing.' }, '"departureId", code');
      for (const [tier, capacity] of allocations) {
        const priceMinor = classes[tier][8] * (craft + 1) + slot * 500_000;
        await insert('departure_class_inventory', { departureId, missionId, travelClassId: classIds[tier], capacity, priceMinor }, '"departureId", "travelClassId"', true);
      }
    }
  }
  const training = await db.query("SELECT to_regprocedure('seed_training_requirements()') IS NOT NULL AS installed");
  if (training.rows[0].installed) await db.query('SELECT seed_training_requirements()');
  await db.query('COMMIT');
  console.log('Mission catalog seed completed.');
} catch (error) {
  await db.query('ROLLBACK').catch(() => {});
  console.error('Mission catalog seed failed. Apply the migration and seed destinations first.', error.code ?? '');
  process.exitCode = 1;
} finally {
  await db.end();
}
