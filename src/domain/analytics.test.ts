import { describe, expect, it } from 'vitest';
import {
  aggregateRecoveryMetrics,
  calculateAnnualizedLogReturnVariance,
  calculateDrawdownMetrics,
  calculatePopulationVariance,
  calculateRealIrr,
  percentile,
} from './analytics';

describe('Domain analytics primitives', () => {
  describe('percentile', () => {
    it('interpolates finite values and handles repeated Infinity without NaN', () => {
      expect(percentile(Float64Array.from([10, 20, 30]), 0.5)).toBe(20);
      expect(percentile(Float64Array.from([10, 20, 30]), 0.05)).toBeCloseTo(11, 6);
      expect(percentile(Float64Array.from([10, 20, 30]), 0.95)).toBeCloseTo(29, 6);
      expect(
        percentile(Float64Array.from([1, 3, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]), 0.5),
      ).toBe(Number.POSITIVE_INFINITY);
      expect(
        percentile(Float64Array.from([Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]), 0.5),
      ).toBe(Number.POSITIVE_INFINITY);
      expect(percentile(Float64Array.from([1, 2, Number.POSITIVE_INFINITY]), 0.5)).toBe(2);
    });
  });

  describe('calculateRealIrr', () => {
    it('matches exact analytical annualised IRR for single lump sum gains, losses, and high growth', () => {
      const twoYearOutflows = new Float64Array(24);
      twoYearOutflows[0] = 100_000;

      // 100k -> 121k over 2 years => exact +10%/yr
      expect(calculateRealIrr(twoYearOutflows, 121_000)).toBeCloseTo(0.1, 6);
      // 100k -> 64k over 2 years => exact -20%/yr
      expect(calculateRealIrr(twoYearOutflows, 64_000)).toBeCloseTo(-0.2, 6);

      // 100k -> 400k over 1 year => exact +300%/yr (exercises upper bracket expansion)
      const oneYearOutflows = new Float64Array(12);
      oneYearOutflows[0] = 100_000;
      expect(calculateRealIrr(oneYearOutflows, 400_000)).toBeCloseTo(3.0, 5);
    });

    it('matches exact analytical annuity-due IRR for monthly DCA deposits', () => {
      // 12 beginning-of-month deposits of 1,000 EUR compounding at exact 1%/month
      const monthlyRate = 0.01;
      const outflows = new Float64Array(12).fill(1_000);
      let terminalWealth = 0;
      for (let m = 0; m < 12; m += 1) {
        terminalWealth += 1_000 * (1 + monthlyRate) ** (12 - m);
      }

      const expectedAnnualIrr = (1 + monthlyRate) ** 12 - 1;
      expect(calculateRealIrr(outflows, terminalWealth)).toBeCloseTo(expectedAnnualIrr, 6);
    });

    it('handles zero-capital, sub-euro capital, and total-wipeout edge cases', () => {
      const zeroOutflows = new Float64Array(12);
      expect(calculateRealIrr(zeroOutflows, 0)).toBe(0);

      const tinyOutflows = new Float64Array(12);
      tinyOutflows[0] = 0.5;
      expect(calculateRealIrr(tinyOutflows, 0.6)).toBeCloseTo(0.2, 6);

      const lumpOutflows = new Float64Array(12);
      lumpOutflows[0] = 50_000;
      expect(calculateRealIrr(lumpOutflows, 0)).toBe(-1);
    });
  });

  describe('calculateDrawdownMetrics and aggregateRecoveryMetrics', () => {
    it('computes zero drawdown and zero recovery time for monotonically rising paths', () => {
      const metrics = calculateDrawdownMetrics(Float64Array.from([1, 1.05, 1.1, 1.1, 1.2]));
      expect(metrics).toEqual({
        maxDrawdown: 0,
        recoveryYears: 0,
        unrecovered: false,
      });
    });

    it('measures Max Drawdown from the peak immediately preceding the drop and preserves first max tie', () => {
      // Flat peak plateau 1.2 at months 1..2, trough 0.6 at month 3 (50% drawdown), regains 1.2 at month 5 => 3 months from month 2
      const plateauSeries = Float64Array.from([1.0, 1.2, 1.2, 0.6, 0.9, 1.2, 1.3]);
      const plateauMetrics = calculateDrawdownMetrics(plateauSeries);
      expect(plateauMetrics.maxDrawdown).toBeCloseTo(0.5, 6);
      expect(plateauMetrics.recoveryYears).toBeCloseTo(3 / 12, 6);
      expect(plateauMetrics.unrecovered).toBe(false);

      // Two equal 50% drawdowns: first recovers in 2 months (months 0..2), second in 3 months (months 2..5) -> preserves first
      const tieSeries = Float64Array.from([1.0, 0.5, 1.0, 0.5, 0.7, 1.0]);
      const tieMetrics = calculateDrawdownMetrics(tieSeries);
      expect(tieMetrics.maxDrawdown).toBeCloseTo(0.5, 6);
      expect(tieMetrics.recoveryYears).toBeCloseTo(2 / 12, 6);
    });

    it('tracks recovery specifically for the Max Drawdown peak even when a smaller drawdown follows', () => {
      // Early 50% drawdown (1.0 -> 0.5 -> 1.0 at month 3, recovery = 3 months), then small unrecovered 10% dip at end
      const series = Float64Array.from([1.0, 0.7, 0.5, 1.0, 1.2, 1.08]);
      const metrics = calculateDrawdownMetrics(series);
      expect(metrics.maxDrawdown).toBeCloseTo(0.5, 6);
      expect(metrics.recoveryYears).toBeCloseTo(3 / 12, 6);
      expect(metrics.unrecovered).toBe(false);
    });

    it('marks unrecovered paths with Infinity recoveryYears and computes censored median, conditional mean, and % unrecovered', () => {
      const unrecoveredPath = calculateDrawdownMetrics(Float64Array.from([1.0, 1.2, 0.8, 0.9, 1.1]));
      expect(unrecoveredPath.maxDrawdown).toBeCloseTo(1 / 3, 6);
      expect(unrecoveredPath.recoveryYears).toBe(Number.POSITIVE_INFINITY);
      expect(unrecoveredPath.unrecovered).toBe(true);

      // 2 recovered + 1 unrecovered => censored median finite, conditional mean over 2 recovered, 33.33% unrecovered
      const mixed = aggregateRecoveryMetrics([
        { maxDrawdown: 0.2, recoveryYears: 1.0, unrecovered: false },
        { maxDrawdown: 0.3, recoveryYears: 3.0, unrecovered: false },
        { maxDrawdown: 0.4, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
      ]);
      expect(mixed.maxDrawdownMedian).toBeCloseTo(0.3, 6);
      expect(mixed.timeToRecoveryMedianYears).toBeCloseTo(3.0, 6);
      expect(mixed.timeToRecoveryP90Years).toBe(Number.POSITIVE_INFINITY);
      expect(mixed.timeToRecoveryP95Years).toBe(Number.POSITIVE_INFINITY);
      expect(mixed.timeToRecoveryConditionalMeanYears).toBeCloseTo(2.0, 6);
      expect(mixed.unrecoveredPathsPct).toBeCloseTo(100 / 3, 6);

      // All recovered [0..10] (11 paths) => exact p50=5, p90=9, p95=9.5
      const allRecovered = aggregateRecoveryMetrics(
        Array.from({ length: 11 }, (_, i) => ({
          maxDrawdown: 0.1,
          recoveryYears: i,
          unrecovered: false,
        })),
      );
      expect(allRecovered.timeToRecoveryMedianYears).toBeCloseTo(5, 6);
      expect(allRecovered.timeToRecoveryP90Years).toBeCloseTo(9, 6);
      expect(allRecovered.timeToRecoveryP95Years).toBeCloseTo(9.5, 6);

      // 19 recovered (1..19) + 1 unrecovered (5%) => finite p50 (10.5) and p90 (18.1), censored p95 (Infinity)
      const tailCensored = aggregateRecoveryMetrics([
        ...Array.from({ length: 19 }, (_, i) => ({
          maxDrawdown: 0.2,
          recoveryYears: i + 1,
          unrecovered: false,
        })),
        { maxDrawdown: 0.5, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
      ]);
      expect(tailCensored.timeToRecoveryMedianYears).toBeCloseTo(10.5, 6);
      expect(tailCensored.timeToRecoveryP90Years).toBeCloseTo(18.1, 6);
      expect(tailCensored.timeToRecoveryP95Years).toBe(Number.POSITIVE_INFINITY);
      expect(tailCensored.unrecoveredPathsPct).toBeCloseTo(5, 6);

      // Majority unrecovered => censored median/p90/p95 are Infinity, conditional mean still over recovered paths
      const majorityUnrecovered = aggregateRecoveryMetrics([
        { maxDrawdown: 0.2, recoveryYears: 1.5, unrecovered: false },
        { maxDrawdown: 0.4, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
        { maxDrawdown: 0.5, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
      ]);
      expect(majorityUnrecovered.timeToRecoveryMedianYears).toBe(Number.POSITIVE_INFINITY);
      expect(majorityUnrecovered.timeToRecoveryP90Years).toBe(Number.POSITIVE_INFINITY);
      expect(majorityUnrecovered.timeToRecoveryP95Years).toBe(Number.POSITIVE_INFINITY);
      expect(majorityUnrecovered.timeToRecoveryConditionalMeanYears).toBeCloseTo(1.5, 6);
      expect(majorityUnrecovered.unrecoveredPathsPct).toBeCloseTo(200 / 3, 6);

      // All unrecovered => conditional mean is null
      const allUnrecovered = aggregateRecoveryMetrics([
        { maxDrawdown: 0.5, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
        { maxDrawdown: 0.6, recoveryYears: Number.POSITIVE_INFINITY, unrecovered: true },
      ]);
      expect(allUnrecovered.timeToRecoveryMedianYears).toBe(Number.POSITIVE_INFINITY);
      expect(allUnrecovered.timeToRecoveryP90Years).toBe(Number.POSITIVE_INFINITY);
      expect(allUnrecovered.timeToRecoveryP95Years).toBe(Number.POSITIVE_INFINITY);
      expect(allUnrecovered.timeToRecoveryConditionalMeanYears).toBeNull();
      expect(allUnrecovered.unrecoveredPathsPct).toBe(100);
    });
  });

  describe('Portfolio Variance and Terminal Wealth Variance', () => {
    it('computes simulated annualised log-return Portfolio Variance and population variance', () => {
      // Cumulative log-returns [-0.2, 0.2] over 1 year => 0.04; over 2 years => 0.02
      expect(
        calculateAnnualizedLogReturnVariance(Float64Array.from([-0.2, 0.2]), 1),
      ).toBeCloseTo(0.04, 10);
      expect(
        calculateAnnualizedLogReturnVariance(Float64Array.from([-0.2, 0.2]), 2),
      ).toBeCloseTo(0.02, 10);
      // Identical log-returns across paths => zero variance
      expect(calculateAnnualizedLogReturnVariance(Float64Array.from([0.5, 0.5, 0.5]), 5)).toBe(0);
      // Empty or non-positive horizon => 0
      expect(calculateAnnualizedLogReturnVariance(new Float64Array(0), 10)).toBe(0);
      expect(calculateAnnualizedLogReturnVariance(Float64Array.from([0.1, 0.3]), 0)).toBe(0);

      // Textbook variance of [2, 4, 4, 4, 5, 5, 7, 9] = 4.0
      expect(calculatePopulationVariance(Float64Array.from([2, 4, 4, 4, 5, 5, 7, 9]))).toBeCloseTo(
        4,
        10,
      );
      expect(calculatePopulationVariance(Float64Array.from([100, 100, 100]))).toBe(0);
      expect(calculatePopulationVariance(new Float64Array(0))).toBe(0);
    });
  });
});
