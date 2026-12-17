BEGIN;

CREATE OR REPLACE FUNCTION validate_refund_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  payment "PaymentAttempt"%ROWTYPE;
  reservation_refunded BIGINT;
  reservation_cap BIGINT;
BEGIN
  PERFORM pg_advisory_xact_lock(717516);
  SELECT * INTO payment FROM "PaymentAttempt" WHERE id = NEW."paymentAttemptId" FOR UPDATE;
  IF NOT FOUND OR payment.outcome <> 'SUCCEEDED' OR payment."userId" <> NEW."userId"
     OR payment."reservationId" IS DISTINCT FROM NEW."reservationId" AND NEW."reservationId" IS NULL
     OR payment."orderId" IS DISTINCT FROM NEW."orderId"
     OR payment.currency <> NEW.currency OR NEW."amountMinor" <= 0 THEN
    RAISE EXCEPTION 'Refund must reference a successful matching payment' USING ERRCODE = '23514';
  END IF;
  IF (SELECT COALESCE(SUM("amountMinor"), 0) FROM "refund_records"
      WHERE "paymentAttemptId" = NEW."paymentAttemptId") + NEW."amountMinor" > payment.amount THEN
    RAISE EXCEPTION 'Refund exceeds successful payment amount' USING ERRCODE = '23514';
  END IF;
  IF NEW."reservationId" IS NOT NULL THEN
    IF payment."reservationId" IS NULL OR NOT EXISTS (
      WITH RECURSIVE descendants(id) AS (
        SELECT payment."reservationId"
        UNION
        SELECT change."replacementReservationId"
        FROM "reservation_changes" change
        JOIN descendants ON change."originalReservationId" = descendants.id
      )
      SELECT 1 FROM descendants
      JOIN reservations target ON target.id = descendants.id
      WHERE descendants.id = NEW."reservationId" AND target."userId" = NEW."userId"
    ) THEN
      RAISE EXCEPTION 'Refund payment is not provenance for the cancelled reservation' USING ERRCODE = '23514';
    END IF;
    PERFORM 1 FROM "cancellation_records" cancellation
      JOIN reservations target ON target.id = cancellation."reservationId"
      WHERE cancellation."reservationId" = NEW."reservationId"
        AND cancellation."userId" = NEW."userId"
        AND target."userId" = NEW."userId"
      FOR UPDATE OF cancellation;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reservation refund requires an owned cancellation record' USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(SUM("amountMinor"), 0) INTO reservation_refunded
      FROM "refund_records" WHERE "reservationId" = NEW."reservationId";
    SELECT "refundCapMinor" INTO reservation_cap
      FROM "cancellation_records" WHERE "reservationId" = NEW."reservationId";
    IF reservation_refunded + NEW."amountMinor" > reservation_cap THEN
      RAISE EXCEPTION 'Refund exceeds cancellation policy entitlement' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."orderId" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "StoreOrder"
    WHERE reference = NEW."orderId" AND (state = 'FULFILLED' OR "fulfilledAt" IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Fulfilled orders cannot be refunded' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION validate_reservation_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original_total BIGINT;
  replacement_total BIGINT;
  available_credit BIGINT;
BEGIN
  PERFORM pg_advisory_xact_lock(717516);
  IF NOT EXISTS (
    SELECT 1 FROM reservations original
    JOIN departure_class_inventory original_inventory
      ON original_inventory."departureId" = original."departureId"
      AND original_inventory."travelClassId" = original."travelClassId"
    JOIN mission_departures original_departure ON original_departure.id = original."departureId"
    JOIN reservations replacement ON replacement.id = NEW."replacementReservationId"
    JOIN departure_class_inventory replacement_inventory
      ON replacement_inventory."departureId" = replacement."departureId"
      AND replacement_inventory."travelClassId" = replacement."travelClassId"
    JOIN mission_departures replacement_departure ON replacement_departure.id = replacement."departureId"
    WHERE original.id = NEW."originalReservationId"
      AND original."userId" = NEW."userId"
      AND replacement."userId" = NEW."userId"
      AND original."partyLeaderId" IS NULL
      AND replacement."partyLeaderId" IS NULL
      AND original.status = 'CONFIRMED'
      AND original."cancelledAt" IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "cancellation_records" cancellation
        WHERE cancellation."reservationId" = original.id
          AND cancellation."userId" = NEW."userId"
      )
      AND replacement.status = 'CONFIRMED'
      AND replacement."cancelledAt" IS NULL
      AND original_departure."missionId" = replacement_departure."missionId"
      AND original_departure.currency = replacement_departure.currency
      AND NOT EXISTS (
        SELECT 1 FROM "reservation_changes" prior
        WHERE prior."originalReservationId" IN (original.id, replacement.id)
      )
  ) THEN
    RAISE EXCEPTION 'Reservation change must link an owned cancellation to an active same-mission replacement' USING ERRCODE = '23514';
  END IF;

  SELECT COALESCE(SUM("amountMinor"), 0) INTO original_total
    FROM reservations WHERE id = NEW."originalReservationId"
      OR "partyLeaderId" = NEW."originalReservationId";
  SELECT COALESCE(SUM("amountMinor"), 0) INTO replacement_total
    FROM reservations WHERE id = NEW."replacementReservationId"
      OR "partyLeaderId" = NEW."replacementReservationId";

  WITH RECURSIVE ancestors(id) AS (
    SELECT NEW."originalReservationId"
    UNION
    SELECT prior."originalReservationId"
    FROM "reservation_changes" prior
    JOIN ancestors ON prior."replacementReservationId" = ancestors.id
  ), payment_funds AS (
    SELECT payment.id,
      payment.amount - COALESCE(SUM(refund."amountMinor"), 0) AS available
    FROM "PaymentAttempt" payment
    JOIN ancestors ON ancestors.id = payment."reservationId"
    LEFT JOIN "refund_records" refund ON refund."paymentAttemptId" = payment.id
    WHERE payment."userId" = NEW."userId" AND payment.outcome = 'SUCCEEDED'
    GROUP BY payment.id, payment.amount
  )
  SELECT COALESCE(SUM(available), 0) INTO available_credit FROM payment_funds;

  IF NEW."priceDifferenceMinor" <> replacement_total - original_total
     OR NEW."transferredCreditMinor" <> LEAST(available_credit, replacement_total) THEN
    RAISE EXCEPTION 'Reservation change price or transferred credit does not reconcile' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;