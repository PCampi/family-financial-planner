import { describe, expect, it } from 'vitest';
import {
  formatAllocationScheduleSummary,
  formatAllocationTooltip,
  formatAxisEur,
  formatEur,
  formatHeaderSchedulePrefix,
  formatInteger,
  formatPercent,
  formatPortfolioVariance,
  formatPrimaryMetrics,
  formatRecoveryYears,
  formatSharePct,
  formatTerminalWealthVariance,
} from './format';

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ');
}

describe('Italian EUR currency and analytics formatting', () => {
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

  it('formats percentages, recovery durations, and variances in Italian locale', () => {
    expect(formatPercent(0.045)).toBe('4,50%');
    expect(formatPercent(-0.1234)).toBe('-12,34%');
    expect(formatSharePct(0)).toBe('0%');
    expect(formatSharePct(12.5)).toBe('12,5%');
    expect(formatSharePct(100)).toBe('100%');

    expect(formatRecoveryYears(0)).toBe('0 yr');
    expect(formatRecoveryYears(2.5)).toBe('2,5 yr');
    expect(formatRecoveryYears(Number.POSITIVE_INFINITY)).toBe('Unrecovered');
    expect(formatRecoveryYears(null)).toBe('—');

    expect(formatPortfolioVariance(0.0096)).toBe('0,0096');
    expect(normalizeSpaces(formatTerminalWealthVariance(4_200_000_000))).toBe('4,2 Mld €²');
    expect(formatInteger(5_000)).toBe('5.000');
    expect(formatInteger(25_000)).toBe('25.000');

    const single = [{ endYear: 20, targetStocksWeight: 0.6 }];
    const multi = [
      { endYear: 15, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.3 },
    ];
    expect(formatAllocationScheduleSummary(single)).toBe('60/40 (Y1–20)');
    expect(formatAllocationScheduleSummary(multi)).toBe('80/20 (Y1–15) → 30/70 (Y16–20)');
    expect(formatHeaderSchedulePrefix(single)).toBe('');
    expect(formatHeaderSchedulePrefix(multi)).toBe('80/20 (Y1–15) → 30/70 (Y16–20) · ');

    expect(formatAllocationTooltip(62.5, 'Stocks')).toEqual(['62,5%', 'Stocks']);
    expect(formatAllocationTooltip(40, 0)).toEqual(['40%', '0']);
    expect(formatAllocationTooltip(40, undefined)).toEqual(['40%', '']);
    expect(formatAllocationTooltip('bad', 'Stocks')).toBeNull();
  });

  it('formats primary summary metrics for null, finite, and censored recovery results', () => {
    expect(formatPrimaryMetrics(null)).toEqual({
      realWealth: '—',
      nominalWealth: '—',
      maxDrawdown: '—',
      recoveryMedian: '—',
      recoveryP90: '—',
      recoveryP95: '—',
      unrecoveredPct: '—',
    });

    const formatted = formatPrimaryMetrics({
      terminalRealMedian: 245_120,
      terminalNominalMedian: 364_230,
      analytics: {
        maxDrawdownMedian: 0.215,
        timeToRecoveryMedianYears: 1.5,
        timeToRecoveryP90Years: 6.2,
        timeToRecoveryP95Years: Number.POSITIVE_INFINITY,
        unrecoveredPathsPct: 7.5,
      },
    });
    expect(normalizeSpaces(formatted.realWealth)).toBe('245.120 €');
    expect(normalizeSpaces(formatted.nominalWealth)).toBe('364.230 €');
    expect(formatted.maxDrawdown).toBe('21,50%');
    expect(formatted.recoveryMedian).toBe('1,5 yr');
    expect(formatted.recoveryP90).toBe('6,2 yr');
    expect(formatted.recoveryP95).toBe('Unrecovered');
    expect(formatted.unrecoveredPct).toBe('7,5%');
  });
});
