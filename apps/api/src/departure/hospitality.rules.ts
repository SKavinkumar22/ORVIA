export type HospitalityState =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'COMPLETED'
  | 'CANCELLED';

export function hospitalityCatalogue(rank: number) {
  const valid =
    Number.isInteger(rank) &&
    rank >= 1 &&
    rank <= 5;

  return [
    {
      code: 'meal-service',
      title: 'Space Dining',
      included: valid,
      minimumRank: 1,
    },
    {
      code: 'refreshments',
      title: 'Passenger Refreshments',
      included: valid,
      minimumRank: 1,
    },
    {
      code: 'cabin-assistance',
      title: 'Cabin Assistance',
      included: valid,
      minimumRank: 1,
    },
    {
      code: 'premium-dining',
      title: 'Premium Dining',
      included: valid && rank >= 2,
      minimumRank: 2,
    },
    {
      code: 'private-dining',
      title: 'Private Dining Experience',
      included: valid && rank >= 3,
      minimumRank: 3,
    },
    {
      code: 'personal-concierge',
      title: 'Personal Concierge',
      included: valid && rank >= 4,
      minimumRank: 4,
    },
    {
      code: 'bespoke-hospitality',
      title: 'Bespoke Hospitality',
      included: valid && rank >= 5,
      minimumRank: 5,
    },
  ];
}

export function hospitalityIncluded(
  rank: number,
  serviceCode: string,
) {
  return hospitalityCatalogue(rank).some(
    service =>
      service.code === serviceCode &&
      service.included,
  );
}

export function hospitalityRequestAllowed(input: {
  active: boolean;
  ready: boolean;
  prepared: boolean;
  checkedIn: boolean;
  included: boolean;
  now: Date;
  departureAt: Date;
}) {
  const now = input.now.getTime();
  const departure = input.departureAt.getTime();

  return Number.isFinite(now) &&
    Number.isFinite(departure) &&
    input.active &&
    input.ready &&
    input.prepared &&
    input.checkedIn &&
    input.included &&
    now >= departure - 48 * 3600000 &&
    now < departure;
}

export function hospitalityTransition(
  current: HospitalityState,
  next: HospitalityState,
  staff: boolean,
) {
  if (current === next) return false;

  if (!staff) {
    return current === 'REQUESTED' &&
      next === 'CANCELLED';
  }

  if (current === 'REQUESTED') {
    return next === 'ACCEPTED' ||
      next === 'CANCELLED';
  }

  if (current === 'ACCEPTED') {
    return next === 'COMPLETED' ||
      next === 'CANCELLED';
  }

  return false;
}
