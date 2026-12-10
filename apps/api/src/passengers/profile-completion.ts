export interface CompletionInput {
  firstName: string;
  lastName: string;
  nationality: string | null;
  country: string | null;
  city: string | null;
  timezone: string | null;
  language: string | null;
}

export function calculateCompletion(
  input: CompletionInput,
) {
  const fields = [
    'firstName',
    'lastName',
    'nationality',
    'country',
    'city',
    'timezone',
    'language',
  ] as const;

  const missing = fields.filter(
    field => !input[field]?.trim(),
  );

  const total = fields.length;
  const completed = total - missing.length;

  return {
    percentage: Math.round(
      (completed / total) * 100,
    ),
    completed,
    total,
    missing: [...missing],
    isComplete: completed === total,
  };
}