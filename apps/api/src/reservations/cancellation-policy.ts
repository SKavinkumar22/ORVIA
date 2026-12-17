export function cancellationRefundBasisPoints(
  departureAt: Date,
  now: Date,
  fullRefundDays: number,
  partialRefundDays: number,
  partialRefundBasisPoints: number,
) {
  if (
    !Number.isInteger(fullRefundDays) ||
    !Number.isInteger(partialRefundDays) ||
    !Number.isInteger(partialRefundBasisPoints) ||
    fullRefundDays <= partialRefundDays ||
    partialRefundDays < 0 ||
    partialRefundBasisPoints < 0 ||
    partialRefundBasisPoints > 10_000
  ) {
    throw new RangeError('Invalid cancellation policy configuration.');
  }

  const remainingMs = departureAt.getTime() - now.getTime();
  const fullThresholdMs = fullRefundDays * 86_400_000;
  const partialThresholdMs = partialRefundDays * 86_400_000;
  if (remainingMs > fullThresholdMs) return 10_000;
  if (remainingMs > partialThresholdMs) return partialRefundBasisPoints;
  return 0;
}