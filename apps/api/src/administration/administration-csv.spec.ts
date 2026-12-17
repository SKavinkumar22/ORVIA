import { describe, expect, it } from 'vitest';
import { csvCell, createCsv } from './administration-csv.js';

describe('Administration CSV safety', () => {
  it.each([
    '=1+1',
    '+1+1',
    '-1+1',
    '@SUM(A1)',
    '  =1+1',
    '\t=1+1',
    '\r=1+1',
    '\n=1+1',
    '\uFEFF=1+1',
  ])('neutralizes formula input', (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`);
  });

  it('escapes quotes', () => {
    expect(csvCell('A"B')).toBe('"A""B"');
  });

  it('preserves commas within a quoted field', () => {
    expect(csvCell('A,B')).toBe('"A,B"');
  });

  it('handles empty values', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });

  it('produces a complete CSV document', () => {
    expect(
      createCsv(['name', 'value'], [['ORVIA', '10']]),
    ).toBe('"name","value"\r\n"ORVIA","10"\r\n');
  });

  it('rejects inconsistent row widths', () => {
    expect(() =>
      createCsv(['a', 'b'], [['a']]),
    ).toThrow();
  });
});

describe('CSV supported value types', () => {
  it('supports primitive values', () => {
    expect(csvCell(123)).toBe('"123"');
    expect(csvCell(123n)).toBe('"123"');
    expect(csvCell(true)).toBe('"true"');
  });

  it('rejects object values', () => {
    expect(() => csvCell({ value: 1 })).toThrow();
  });

  it('rejects arrays', () => {
    expect(() => csvCell(['value'])).toThrow();
  });
});
