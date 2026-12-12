BEGIN;

ALTER TYPE "ReservationStatus" ADD VALUE 'CANCELLED';

ALTER TABLE reservations
  ADD COLUMN "partyLeaderId" uuid,
  ADD COLUMN "travelerName" varchar(201),
  ADD COLUMN "cancelledAt" timestamptz(3),
  ADD CONSTRAINT reservation_party_not_self CHECK ("partyLeaderId" IS DISTINCT FROM id),
  ADD CONSTRAINT reservation_cancellation_window CHECK (
    "cancelledAt" IS NULL OR (status = 'CONFIRMED' AND "cancelledAt" >= "confirmedAt")
  );

CREATE UNIQUE INDEX reservation_party_identity_key
  ON reservations (id, "userId", "departureId", "travelClassId");
CREATE INDEX reservation_party_leader_idx ON reservations ("partyLeaderId");
ALTER TABLE reservations ADD CONSTRAINT reservation_party_leader_fkey
  FOREIGN KEY ("partyLeaderId", "userId", "departureId", "travelClassId")
  REFERENCES reservations (id, "userId", "departureId", "travelClassId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

DROP INDEX reservation_active_accommodation_key;
CREATE UNIQUE INDEX reservation_active_accommodation_key
  ON reservations ("departureId", "travelClassId", position)
  WHERE status IN ('HELD', 'CONFIRMED') AND "cancelledAt" IS NULL;

DROP INDEX reservation_single_passenger_hold_key;
CREATE UNIQUE INDEX reservation_single_passenger_hold_key
  ON reservations ("userId") WHERE status = 'HELD' AND "partyLeaderId" IS NULL;

DROP INDEX reservation_passenger_departure_confirmed_key;
CREATE UNIQUE INDEX reservation_passenger_departure_confirmed_key
  ON reservations ("userId", "departureId")
  WHERE status = 'CONFIRMED' AND "partyLeaderId" IS NULL AND "cancelledAt" IS NULL;

CREATE OR REPLACE FUNCTION preserve_confirmed_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'CONFIRMED' AND (
    (to_jsonb(NEW) - 'classCapacity' - 'cancelledAt') IS DISTINCT FROM
      (to_jsonb(OLD) - 'classCapacity' - 'cancelledAt')
    OR (OLD."cancelledAt" IS NOT NULL AND NEW."cancelledAt" IS DISTINCT FROM OLD."cancelledAt")
  ) THEN
    RAISE EXCEPTION 'Confirmed reservation snapshots are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
