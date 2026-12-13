BEGIN;

-- CreateEnum
CREATE TYPE "TrainingState" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DemoState" AS ENUM ('NOT_STARTED', 'PENDING_REVIEW', 'DEMO_ASSESSMENT_COMPLETED', 'DEMO_FOLLOW_UP_REQUIRED');

-- CreateTable
CREATE TABLE "Programme" (
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "level" TEXT NOT NULL,
    "prerequisite" TEXT,

    CONSTRAINT "Programme_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "TrainingRequirement" (
    "missionId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "mandatory" BOOLEAN NOT NULL,

    CONSTRAINT "TrainingRequirement_pkey" PRIMARY KEY ("missionId","code")
);

-- CreateTable
CREATE TABLE "TrainingCentre" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,

    CONSTRAINT "TrainingCentre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Instructor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "speciality" TEXT NOT NULL,

    CONSTRAINT "Instructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingSession" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "centreId" TEXT NOT NULL,
    "instructorId" TEXT NOT NULL,
    "starts" TIMESTAMPTZ(3) NOT NULL,
    "ends" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "cancelled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TrainingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrolment" (
    "id" UUID NOT NULL,
    "reservationId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "state" "TrainingState" NOT NULL DEFAULT 'SCHEDULED',

    CONSTRAINT "Enrolment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoAssessment" (
    "reservationId" UUID NOT NULL,
    "state" "DemoState" NOT NULL,

    CONSTRAINT "DemoAssessment_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "ProgressEvent" (
    "id" BIGSERIAL NOT NULL,
    "enrolmentId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "state" "TrainingState" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentEvent" (
    "id" BIGSERIAL NOT NULL,
    "reservationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "state" "DemoState" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrainingSession_code_starts_key" ON "TrainingSession"("code", "starts");

-- CreateIndex
CREATE INDEX "Enrolment_sessionId_state_idx" ON "Enrolment"("sessionId", "state");

-- CreateIndex
CREATE INDEX "Enrolment_reservationId_state_idx" ON "Enrolment"("reservationId", "state");

-- CreateIndex
CREATE INDEX "ProgressEvent_enrolmentId_at_idx" ON "ProgressEvent"("enrolmentId", "at");

-- CreateIndex
CREATE INDEX "AssessmentEvent_reservationId_at_idx" ON "AssessmentEvent"("reservationId", "at");

-- AddForeignKey
ALTER TABLE "Programme" ADD CONSTRAINT "Programme_prerequisite_fkey" FOREIGN KEY ("prerequisite") REFERENCES "Programme"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRequirement" ADD CONSTRAINT "TrainingRequirement_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRequirement" ADD CONSTRAINT "TrainingRequirement_code_fkey" FOREIGN KEY ("code") REFERENCES "Programme"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "TrainingCentre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_code_fkey" FOREIGN KEY ("code") REFERENCES "Programme"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrolment" ADD CONSTRAINT "Enrolment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrolment" ADD CONSTRAINT "Enrolment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TrainingSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoAssessment" ADD CONSTRAINT "DemoAssessment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEvent" ADD CONSTRAINT "ProgressEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEvent" ADD CONSTRAINT "ProgressEvent_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "Enrolment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentEvent" ADD CONSTRAINT "AssessmentEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentEvent" ADD CONSTRAINT "AssessmentEvent_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "DemoAssessment"("reservationId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingSession" ADD CHECK (capacity > 0 AND ends > starts);
ALTER TABLE "Programme" ADD CHECK (minutes > 0 AND prerequisite <> code);
CREATE UNIQUE INDEX training_active_slot ON "Enrolment" ("reservationId","sessionId")
  WHERE state <> 'CANCELLED';

-- Same row lock as enrolment writes, including every member of a party.
CREATE FUNCTION cancel_future_training() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  WITH released AS (
    UPDATE "Enrolment" e SET state='CANCELLED'
    FROM "TrainingSession" s
    WHERE e."reservationId"=NEW.id AND e."sessionId"=s.id
      AND e.state='SCHEDULED' AND s.starts > NEW."cancelledAt"
    RETURNING e.id
  )
  INSERT INTO "ProgressEvent" ("enrolmentId","actorId",state)
    SELECT id,NEW."userId",'CANCELLED' FROM released;
  RETURN NEW;
END $$;
CREATE TRIGGER reservation_training_release AFTER UPDATE OF "cancelledAt" ON reservations
FOR EACH ROW WHEN (OLD."cancelledAt" IS NULL AND NEW."cancelledAt" IS NOT NULL)
EXECUTE FUNCTION cancel_future_training();

INSERT INTO "Programme" (code,title,description,minutes,level,prerequisite) VALUES
('orientation','Spaceflight orientation','Follow a fictional journey from the departure lounge to orbital arrival.',45,'Introductory',NULL),
('cockpit','Cockpit familiarization','Explore the flight deck layout and crew roles in a virtual tour.',60,'Introductory',NULL),
('gravity','Acceleration and G-force awareness','Compare illustrated acceleration profiles across flight phases.',45,'Introductory',NULL),
('float','Zero-gravity familiarization','Explore everyday cabin life in a weightless environment through film.',60,'Introductory',NULL),
('evacuation','Emergency evacuation','Discuss evacuation signage and crew communication in a tabletop scenario.',60,'Intermediate','safety'),
('safety','Spacecraft safety procedures','Review fictional cabin briefings and passenger responsibilities.',45,'Introductory',NULL),
('pool','Neutral buoyancy familiarization','Discover how pool simulations represent movement in space.',75,'Intermediate','float'),
('eva','Advanced spacewalk awareness','Observe a narrated virtual exterior inspection and discuss crew coordination.',90,'Advanced','pool'),
('medical','Medical readiness orientation','Learn how the simulated review works and what information stays private.',30,'Introductory',NULL);

-- Also used by the mission seed on empty installations.
CREATE FUNCTION seed_training_requirements() RETURNS void LANGUAGE sql AS $$
INSERT INTO "TrainingRequirement" ("missionId",code,mandatory)
SELECT m.id,p.code,p.code IN ('orientation','safety','medical')
 OR (m.slug <> 'earth-orbit-circuit' AND p.code IN ('gravity','float'))
 OR (m.slug IN ('mars-orbital-expedition','saturn-rings-observatory') AND p.code='evacuation')
 OR (m.slug='saturn-rings-observatory' AND p.code='cockpit')
FROM missions m CROSS JOIN "Programme" p
WHERE m.slug IN ('earth-orbit-circuit','lunar-far-side-flyby','mars-orbital-expedition','saturn-rings-observatory')
AND (p.code <> 'eva' OR m.slug <> 'earth-orbit-circuit')
ON CONFLICT DO NOTHING;
$$;
SELECT seed_training_requirements();

INSERT INTO "TrainingCentre" VALUES ('arc','Arc Simulation Hall','Bengaluru'),('sky','Skybridge Studio','Hyderabad');
INSERT INTO "Instructor" VALUES ('a','Mira Sen','Passenger orientation'),('b','Theo Rao','Cabin simulations');
INSERT INTO "TrainingSession" (id,code,"centreId","instructorId",starts,ends,capacity)
SELECT gen_random_uuid(),code,CASE WHEN n%2=0 THEN 'arc' ELSE 'sky' END,
 CASE WHEN n%2=0 THEN 'a' ELSE 'b' END,t,t+minutes*interval '1 minute',12
FROM (SELECT *,row_number() OVER (ORDER BY code) AS n FROM "Programme") p
CROSS JOIN generate_series(1,28) day_no
CROSS JOIN LATERAL (SELECT date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
 + day_no*interval '1 day' + (3+floor((n-1)/2)*2)*interval '1 hour' AS t) x;

COMMIT;
