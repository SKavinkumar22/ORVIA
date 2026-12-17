export function reservationFinancialBalance(input: {
  totalMinor: bigint;
  successfulPaymentsMinor: bigint;
  transferredInMinor: bigint;
  transferredOutMinor: bigint;
  refundedMinor: bigint;
  closed: boolean;
}) {
  const netFundedMinor =
    input.successfulPaymentsMinor +
    input.transferredInMinor -
    input.transferredOutMinor -
    input.refundedMinor;
  return {
    netFundedMinor,
    balanceMinor: input.closed
      ? 0n
      : input.totalMinor - netFundedMinor,
  };
}
