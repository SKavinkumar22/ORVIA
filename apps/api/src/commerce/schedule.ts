export function schedule(
  total: bigint,
  parts: number,
  start: Date,
  departure: Date,
  days = 7,
) {
  if (!Number.isSafeInteger(days) || days < 1 || days > 365)
    throw new Error('Invalid sandbox deadline configuration');
  const end = departure.getTime() - days * 86400000;
  if (
    ![1, 2, 3].includes(parts) ||
    total < BigInt(parts) ||
    departure <= start ||
    (parts > 1 && end - start.getTime() < parts - 1)
  )
    return [];
  const base = total / BigInt(parts);
  return Array.from({ length: parts }, (_, i) => ({
    sequence: i + 1,
    amount: i === parts - 1 ? total - base * BigInt(i) : base,
    dueAt: new Date(
      +start + Math.floor(((end - Number(start)) * i) / Math.max(1, parts - 1)),
    ),
  }));
}
