export function experienceEntitlements(rank: number) {
  const valid = Number.isInteger(rank) && rank >= 1 && rank <= 5;

  return [
    {
      code: 'terminal',
      title: 'Passenger Terminal',
      description: 'Simulated departure terminal and passenger assistance.',
      included: valid,
    },
    {
      code: 'waiting',
      title: 'Passenger Waiting Area',
      description: 'Standard pre-departure waiting facilities.',
      included: valid,
    },
    {
      code: 'premium-lounge',
      title: 'Premium Lounge',
      description: 'Enhanced pre-departure comfort and refreshments.',
      included: valid && rank >= 2,
    },
    {
      code: 'priority',
      title: 'Priority Assistance',
      description: 'Priority support throughout the simulated departure.',
      included: valid && rank >= 2,
    },
    {
      code: 'private-lounge',
      title: 'Private Lounge',
      description: 'Exclusive simulated passenger lounge.',
      included: valid && rank >= 3,
    },
    {
      code: 'concierge',
      title: 'Dedicated Concierge',
      description: 'Personalized passenger service assistance.',
      included: valid && rank >= 4,
    },
    {
      code: 'transfer',
      title: 'Private Transfer',
      description: 'Conceptual private spaceport transfer experience.',
      included: valid && rank >= 5,
    },
  ];
}

export function experienceAccess(input: {
  included: boolean;
  active: boolean;
  ready: boolean;
  checkedIn: boolean;
  now: Date;
  departureAt: Date;
}) {
  if (!input.included) return 'NOT_INCLUDED';
  if (!input.active) return 'UNAVAILABLE';

  const departure = input.departureAt.getTime();
  const now = input.now.getTime();

  if (!Number.isFinite(departure) || !Number.isFinite(now)) {
    return 'UNAVAILABLE';
  }

  if (now >= departure) return 'CLOSED';

  if (!input.ready || !input.checkedIn) {
    return 'PREPARATION_REQUIRED';
  }

  if (now < departure - 4 * 3600000) {
    return 'UPCOMING';
  }

  return 'AVAILABLE';
}

export function departureTimeline(departureAt: Date) {
  const departure = departureAt.getTime();

  return [
    {
      code: 'check-in-open',
      title: 'Digital check-in opens',
      at: new Date(departure - 48 * 3600000),
    },
    {
      code: 'spaceport-arrival',
      title: 'Suggested simulated spaceport arrival',
      at: new Date(departure - 4 * 3600000),
    },
    {
      code: 'check-in-close',
      title: 'Digital check-in closes',
      at: new Date(departure - 2 * 3600000),
    },
    {
      code: 'boarding-open',
      title: 'Simulated boarding opens',
      at: new Date(departure - 2 * 3600000),
    },
    {
      code: 'boarding-close',
      title: 'Simulated boarding closes',
      at: new Date(departure - 30 * 60000),
    },
    {
      code: 'departure',
      title: 'Scheduled simulated departure',
      at: departureAt,
    },
  ];
}
