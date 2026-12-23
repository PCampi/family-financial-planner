import { describe, expect, it } from 'vitest';
import { formatAxisEur, formatEur } from './format';

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ');
}

describe('Italian EUR currency and chart Y-axis formatting', () => {
  it('formats full EUR amounts in Italian locale rounded to whole euros', () => {
    expect(normalizeSpaces(formatEur(0))).toBe('0 €');
    expect(normalizeSpaces(formatEur(144_297.4))).toBe('144.297 €');
    expect(normalizeSpaces(formatEur(1_000_000))).toBe('1.000.000 €');
  });

  it('produces unique Italian Y-axis tick labels across small, medium, and million-EUR scales', () => {
    expect([0, 350, 700, 1_050, 1_400].map(formatAxisEur).map(normalizeSpaces)).toEqual([
      '0 €',
      '350 €',
      '700 €',
      '1,05K €',
      '1,4K €',
    ]);

    expect([0, 850, 1_700, 2_550, 3_400].map(formatAxisEur).map(normalizeSpaces)).toEqual([
      '0 €',
      '850 €',
      '1,7K €',
      '2,55K €',
      '3,4K €',
    ]);

    expect([0, 10_000, 12_500, 85_000, 340_000].map(formatAxisEur).map(normalizeSpaces)).toEqual([
      '0 €',
      '10K €',
      '12,5K €',
      '85K €',
      '340K €',
    ]);

    expect([1_000_000, 1_250_000, 1_500_000, 2_500_000].map(formatAxisEur).map(normalizeSpaces)).toEqual([
      '1 Mln €',
      '1,25 Mln €',
      '1,5 Mln €',
      '2,5 Mln €',
    ]);

    expect(normalizeSpaces(formatAxisEur(-12_500))).toBe('-12,5K €');
  });
});
