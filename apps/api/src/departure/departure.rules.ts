export function checkInWindow(now: Date, departure: Date) {
  const opensAt = new Date(departure.getTime() - 48 * 3600000);
  const closesAt = new Date(departure.getTime() - 2 * 3600000);

  return {
    opensAt,
    closesAt,
    open: now >= opensAt && now < closesAt,
    state: now >= closesAt ? 'CLOSED' : now < opensAt ? 'UPCOMING' : 'OPEN',
  };
}

export function readiness(input: {
  reservation: boolean;
  payment: boolean;
  training: boolean;
  assessment: boolean;
}) {
  const checks = [
    { code: 'reservation', label: 'Confirmed reservation', complete: input.reservation },
    { code: 'payment', label: 'Full payment', complete: input.payment },
    { code: 'training', label: 'Mandatory training', complete: input.training },
    { code: 'assessment', label: 'Demo assessment', complete: input.assessment },
  ];

  const completed = checks.filter(check => check.complete).length;

  return {
    checks,
    completed,
    total: checks.length,
    percent: Math.round(100 * completed / checks.length),
    ready: completed === checks.length,
  };
}
