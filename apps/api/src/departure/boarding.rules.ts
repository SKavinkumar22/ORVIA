export function baggageAllowance(rank: number) {
  const limits = [
    { bags: 2, weightGrams: 20000 },
    { bags: 3, weightGrams: 30000 },
    { bags: 4, weightGrams: 40000 },
    { bags: 5, weightGrams: 50000 },
    { bags: 6, weightGrams: 60000 },
  ];

  if (!Number.isInteger(rank) || rank < 1 || rank > limits.length) {
    return null;
  }

  return limits[rank - 1];
}

export function validBaggage(
  rank: number,
  bags: number,
  weightGrams: number,
) {
  const allowance = baggageAllowance(rank);

  if (!allowance) return false;

  if (!Number.isSafeInteger(bags) ||
      !Number.isSafeInteger(weightGrams)) {
    return false;
  }

  if (bags < 0 || weightGrams < 0) return false;

  if ((bags === 0) !== (weightGrams === 0)) return false;

  return bags <= allowance.bags &&
    weightGrams <= allowance.weightGrams;
}

export function boardingWindow(now: Date, departure: Date) {
  const opensAt = new Date(departure.getTime() - 2 * 3600000);

  const closesAt = new Date(departure.getTime() - 30 * 60000);

  return {
    opensAt,
    closesAt,
    open: now >= opensAt && now < closesAt,
    state: now >= closesAt
      ? 'CLOSED'
      : now < opensAt
        ? 'UPCOMING'
        : 'OPEN',
  };
}

export function boardingEligible(input: {
  active: boolean;
  readiness: boolean;
  preparation: boolean;
  checkIn: boolean;
  baggage: boolean;
  state: 'ISSUED' | 'BOARDED' | 'INVALIDATED';
  windowOpen: boolean;
}) {
  return input.active &&
    input.readiness &&
    input.preparation &&
    input.checkIn &&
    input.baggage &&
    input.state === 'ISSUED' &&
    input.windowOpen;
}
