import { describe, expect, it } from 'vitest';
import { createPrng, type SeededPrng } from './prng';
import {
  STUDENT_T_DEGREES_OF_FREEDOM,
  sampleAssetShocks,
  sampleChiSquared,
  type ReturnModel,
} from './returns';

function createMockPrng(
  uniforms: readonly number[],
  normalPairs: readonly (readonly [number, number])[],
): SeededPrng & { readonly uniformCalls: () => number; readonly normalCalls: () => number } {
  let uIndex = 0;
  let nIndex = 0;
  return {
    nextUniform: () => {
      const value = uniforms[uIndex]!;
      uIndex += 1;
      return value;
    },
    nextStandardNormalPair: () => {
      const pair = normalPairs[nIndex]!;
      nIndex += 1;
      return pair;
    },
    uniformCalls: () => uIndex,
    normalCalls: () => nIndex,
  };
}

interface SampleStats {
  readonly mean1: number;
  readonly mean2: number;
  readonly var1: number;
  readonly var2: number;
  readonly corr: number;
  readonly excessKurtosis1: number;
  readonly jointCrashCount: number;
}

function collectShockStats(
  returnModel: ReturnModel,
  correlation: number,
  sampleCount: number,
  seed: number,
): SampleStats {
  const prng = createPrng(seed);
  const corrComplement = Math.sqrt(1 - correlation * correlation);
  let sum1 = 0;
  let sum2 = 0;
  let sumSq1 = 0;
  let sumSq2 = 0;
  let sumProd = 0;
  let sumFourth1 = 0;
  let jointCrashCount = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const [s1, s2] = sampleAssetShocks(returnModel, correlation, corrComplement, prng);
    sum1 += s1;
    sum2 += s2;
    sumSq1 += s1 * s1;
    sumSq2 += s2 * s2;
    sumProd += s1 * s2;
    sumFourth1 += s1 * s1 * s1 * s1;
    if (s1 < -2.5 && s2 < -2.5) {
      jointCrashCount += 1;
    }
  }

  const mean1 = sum1 / sampleCount;
  const mean2 = sum2 / sampleCount;
  const var1 = sumSq1 / sampleCount - mean1 * mean1;
  const var2 = sumSq2 / sampleCount - mean2 * mean2;
  const cov = sumProd / sampleCount - mean1 * mean2;
  const corr = cov / Math.sqrt(var1 * var2);
  const fourthMoment1 = sumFourth1 / sampleCount;
  const excessKurtosis1 = fourthMoment1 / (var1 * var1) - 3;

  return { mean1, mean2, var1, var2, corr, excessKurtosis1, jointCrashCount };
}

describe('Chi-squared sampling', () => {
  it('matches exact analytical sum of exponentials and odd normal squared, guarding u = 0', () => {
    const evenMock = createMockPrng([0.5, 0.25, 0.5, 0.25, 0.5], []);
    const chi10 = sampleChiSquared(evenMock, 10);
    const expectedChi10 =
      -2 * Math.log(0.5) * 3 + -2 * Math.log(0.25) * 2;
    expect(chi10).toBeCloseTo(expectedChi10, 12);
    expect(evenMock.uniformCalls()).toBe(5);
    expect(evenMock.normalCalls()).toBe(0);

    const oddMock = createMockPrng([0.5], [[1.5, -0.7]]);
    const chi3 = sampleChiSquared(oddMock, 3);
    expect(chi3).toBeCloseTo(-2 * Math.log(0.5) + 1.5 * 1.5, 12);
    expect(oddMock.uniformCalls()).toBe(1);
    expect(oddMock.normalCalls()).toBe(1);

    const zeroBoundaryMock = createMockPrng([0], [[0, 0]]);
    const chiZero = sampleChiSquared(zeroBoundaryMock, 3);
    expect(Number.isFinite(chiZero)).toBe(true);
    expect(chiZero).toBeCloseTo(-2 * Math.log(Number.MIN_VALUE), 10);
  });

  it('reproduces theoretical mean (df) and variance (2 * df) for df = 3, 5, 10', () => {
    const count = 30_000;
    for (const df of [3, 5, 10]) {
      const prng = createPrng(1000 + df);
      let sum = 0;
      let sumSq = 0;
      for (let i = 0; i < count; i += 1) {
        const w = sampleChiSquared(prng, df);
        expect(w).toBeGreaterThan(0);
        sum += w;
        sumSq += w * w;
      }
      const mean = sum / count;
      const variance = sumSq / count - mean * mean;
      expect(Math.abs(mean - df)).toBeLessThan(0.15);
      expect(Math.abs(variance - 2 * df)).toBeLessThan(0.75);
    }
  });
});

describe('Variance-matched bivariate asset shocks', () => {
  it('maps tail presets to Mild (10), Moderate (5), and Severe (3) degrees of freedom', () => {
    expect(STUDENT_T_DEGREES_OF_FREEDOM).toEqual({
      'student-t-mild': 10,
      'student-t-moderate': 5,
      'student-t-severe': 3,
    });
  });

  it('matches exact analytical GBM and common-gamma Student-t formulas with injected PRNG', () => {
    const rho = 0.6;
    const comp = Math.sqrt(1 - rho * rho);

    const gbmMock = createMockPrng([], [[1.2, -0.5]]);
    const [g1, g2] = sampleAssetShocks('gbm', rho, comp, gbmMock);
    expect(g1).toBeCloseTo(1.2, 12);
    expect(g2).toBeCloseTo(rho * 1.2 + comp * -0.5, 12);
    expect(gbmMock.normalCalls()).toBe(1);
    expect(gbmMock.uniformCalls()).toBe(0);

    const mildMock = createMockPrng([0.5, 0.5, 0.5, 0.5, 0.5], [[1.2, -0.5]]);
    const [m1, m2] = sampleAssetShocks('student-t-mild', rho, comp, mildMock);
    const expectedChi10 = 5 * -2 * Math.log(0.5);
    const mildScale = Math.sqrt((10 - 2) / expectedChi10);
    expect(m1).toBeCloseTo(1.2 * mildScale, 12);
    expect(m2).toBeCloseTo((rho * 1.2 + comp * -0.5) * mildScale, 12);

    const severeMock = createMockPrng([0.25], [[-2.0, 1.0], [0.5, 0.0]]);
    const [s1, s2] = sampleAssetShocks('student-t-severe', rho, comp, severeMock);
    const expectedChi3 = -2 * Math.log(0.25) + 0.5 * 0.5;
    const severeScale = Math.sqrt((3 - 2) / expectedChi3);
    expect(s1).toBeCloseTo(-2.0 * severeScale, 12);
    expect(s2).toBeCloseTo((rho * -2.0 + comp * 1.0) * severeScale, 12);
  });

  it('preserves unit variance and correlation across all presets while thickening marginal and joint crash tails', () => {
    const sampleCount = 100_000;
    const gbm = collectShockStats('gbm', 0, sampleCount, 2026);
    const mild = collectShockStats('student-t-mild', 0, sampleCount, 2026);
    const moderate = collectShockStats('student-t-moderate', 0, sampleCount, 2026);
    const severe = collectShockStats('student-t-severe', 0, sampleCount, 2026);

    for (const [stats, varTol, corrTol] of [
      [gbm, 0.04, 0.03],
      [mild, 0.05, 0.03],
      [moderate, 0.06, 0.03],
      [severe, 0.15, 0.1],
    ] as const) {
      expect(Math.abs(stats.mean1)).toBeLessThan(0.03);
      expect(Math.abs(stats.mean2)).toBeLessThan(0.03);
      expect(Math.abs(stats.var1 - 1)).toBeLessThan(varTol);
      expect(Math.abs(stats.var2 - 1)).toBeLessThan(varTol);
      expect(Math.abs(stats.corr)).toBeLessThan(corrTol);
    }

    // Marginal excess kurtosis matches theoretical 0 (GBM), 1 (df=10), 6 (df=5), and strictly increases with heavier tails
    expect(Math.abs(gbm.excessKurtosis1)).toBeLessThan(0.15);
    expect(mild.excessKurtosis1).toBeGreaterThan(0.7);
    expect(mild.excessKurtosis1).toBeLessThan(1.4);
    expect(moderate.excessKurtosis1).toBeGreaterThan(mild.excessKurtosis1 + 1.5);
    expect(severe.excessKurtosis1).toBeGreaterThan(moderate.excessKurtosis1);

    // Common-gamma mixing induces joint crash tail dependence even at rho = 0
    expect(mild.jointCrashCount).toBeGreaterThan(gbm.jointCrashCount * 3);
    expect(moderate.jointCrashCount).toBeGreaterThan(mild.jointCrashCount);
    expect(severe.jointCrashCount).toBeGreaterThan(moderate.jointCrashCount);

    // Non-zero correlation is preserved under variance-matched Student-t
    const correlated = collectShockStats('student-t-moderate', 0.6, 40_000, 9001);
    expect(Math.abs(correlated.corr - 0.6)).toBeLessThan(0.03);
    expect(Math.abs(correlated.var1 - 1)).toBeLessThan(0.06);
    expect(Math.abs(correlated.var2 - 1)).toBeLessThan(0.06);
  });
});
