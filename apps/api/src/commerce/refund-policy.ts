export function calculateRefund(amountMinor: bigint, basisPoints: number) {
  if (
    amountMinor < 0n ||
    !Number.isInteger(basisPoints) ||
    basisPoints < 0 ||
    basisPoints > 10_000
  ) {
    throw new RangeError('Invalid refund policy input.');
  }

  return (amountMinor * BigInt(basisPoints)) / 10_000n;
}