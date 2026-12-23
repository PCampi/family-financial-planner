import { describe, expect, it } from 'vitest';
import { formatAxisEur, formatEur } from './format';

describe('EUR currency and chart Y-axis formatting', () => {
  it('formats full EUR amounts rounded to whole euros', () => {
    expect(formatEur(0)).toBe('€0');
    expect(formatEur(144_297.4)).toBe('€144,297');
  });

  it('produces unique Y-axis tick labels across small, medium, and million-EUR scales', () => {
    // Regression: small Lump Sum (e.g. €1,000 over 1y or 20y) previously collapsed into duplicate €0k / €1k / €3k ticks
    expect([0, 350, 700, 1_050, 1_400].map(formatAxisEur)).toEqual([
      '€0',
      '€350',
      '€700',
      '€1.05K',
      '€1.4K',
    ]);

    expect([0, 850, 1_700, 2_550, 3_400].map(formatAxisEur)).toEqual([
      '€0',
      '€850',
      '€1.7K',
      '€2.55K',
      '€3.4K',
    ]);

    expect([0, 10_000, 12_500, 85_000, 340_000].map(formatAxisEur)).toEqual([
      '€0',
      '€10K',
      '€12.5K',
      '€85K',
      '€340K',
    ]);

    expect([1_000_000, 1_250_000, 1_500_000, 2_500_000].map(formatAxisEur)).toEqual([
      '€1M',
      '€1.25M',
      '€1.5M',
      '€2.5M',
    ]);

    expect(formatAxisEur(-12_500)).toBe('-€12.5K');
  });
});
