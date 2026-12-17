export function csvCell(value: unknown): string {
  let text: string;

  if (value === null || value === undefined) {
    text = '';
  } else if (typeof value === 'string') {
    text = value;
  } else if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    text = String(value);
  } else {
    throw new Error('Unsupported CSV cell type.');
  }

  // Protect spreadsheet users from formula execution.
  if (
    /^[\s\uFEFF]*[=+\-@]/u.test(text) ||
    /^[\t\r\n]/u.test(text)
  ) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

export function createCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => {
      if (row.length !== headers.length) {
        throw new Error('Invalid CSV row width.');
      }

      return row.map(csvCell).join(',');
    }),
  ];

  return lines.join('\r\n') + '\r\n';
}
