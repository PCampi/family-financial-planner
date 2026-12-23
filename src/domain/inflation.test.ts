import { describe, expect, it } from 'vitest';
import {
  INFLATION_AR1_PERSISTENCE,
  INFLATION_STUDENT_T_DF,
  createMonthlyInflationParams,
  stepMonthlyInflation,
} from './inflation';
import { createPrng, type SeededPrng } from './prng';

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

describe('Stochastic Fat-Tailed AR(1) Inflation Model', () => {
  it('returns exact constant monthly inflation factor with zero PRNG calls in constant mode', () => {
    const params = createMonthlyInflationParams('constant', 0.02, 0.015);
    const mock = createMockPrng([], []);
    const step = stepMonthlyInflation(0.01, params, mock);

    expect(step.monthlyFactor).toBe(1.02 ** (1 / 12));
    expect(step.monthlyLogRate).toBeCloseTo(Math.log(1.02) / 12, 12);
    expect(mock.uniformCalls()).toBe(0);
    expect(mock.normalCalls()).toBe(0);
  });

  it('matches exact analytical AR(1) Student-t transition under an injected mock PRNG and collapses to constant at zero volatility', () => {
    const annualRate = 0.03;
    const annualVol = 0.02;
    const params = createMonthlyInflationParams('stochastic-t', annualRate, annualVol);
    const phi = INFLATION_AR1_PERSISTENCE;
    const df = INFLATION_STUDENT_T_DF;

    // Independent closed-form annual variance multiplier A(phi) = 12 + 2 * sum_{k=1..11} (12 - k) * phi^k
    const closedFormA =
      12 + (2 * phi * (12 * (1 - phi) - (1 - phi ** 12))) / ((1 - phi) * (1 - phi));
    const expectedInnovationStd = annualVol * Math.sqrt((1 - phi * phi) / closedFormA);
    expect(params.innovationStdDev).toBeCloseTo(expectedInnovationStd, 12);

    // df = 5 => 2 uniforms + 1 normal for chiSq, plus 1 normal for shock numerator
    const mock = createMockPrng([0.5, 0.25], [[1.4, -0.2], [0.8, 0.1]]);
    const prevLogRate = params.targetMonthlyLogRate + 0.002;
    const step = stepMonthlyInflation(prevLogRate, params, mock);

    const expectedChi5 = -2 * Math.log(0.5) + -2 * Math.log(0.25) + 0.8 * 0.8;
    const expectedShock = 1.4 * Math.sqrt((df - 2) / expectedChi5);
    const expectedLogRate =
      params.targetMonthlyLogRate +
      phi * (prevLogRate - params.targetMonthlyLogRate) +
      expectedInnovationStd * expectedShock;

    expect(step.monthlyLogRate).toBeCloseTo(expectedLogRate, 12);
    expect(step.monthlyFactor).toBeCloseTo(Math.exp(expectedLogRate), 12);
    expect(mock.uniformCalls()).toBe(2);
    expect(mock.normalCalls()).toBe(2);

    // Zero inflation volatility collapses stochastic-t onto exact target constant monthly inflation
    const zeroVolParams = createMonthlyInflationParams('stochastic-t', 0.02, 0);
    const zeroVolStep = stepMonthlyInflation(
      zeroVolParams.targetMonthlyLogRate,
      zeroVolParams,
      createPrng(99),
    );
    expect(zeroVolStep.monthlyLogRate).toBeCloseTo(Math.log(1.02) / 12, 12);
    expect(zeroVolStep.monthlyFactor).toBeCloseTo(1.02 ** (1 / 12), 12);
  });

  it('reproduces target mean inflation, AR(1) lag-1 persistence, calibrated annualized volatility, and fat-tailed innovations', () => {
    const annualRate = 0.025;
    const annualVol = 0.02;
    const params = createMonthlyInflationParams('stochastic-t', annualRate, annualVol);
    const prng = createPrng(2026);

    // Burn in 120 months, then observe 6,000 non-overlapping years (72,000 months)
    let logRate = params.targetMonthlyLogRate;
    for (let i = 0; i < 120; i += 1) {
      logRate = stepMonthlyInflation(logRate, params, prng).monthlyLogRate;
    }

    const numYears = 6_000;
    const totalMonths = numYears * 12;
    let sumAnnual = 0;
    let sumAnnualSq = 0;
    let sumX = 0;
    let sumXSq = 0;
    let sumLagProd = 0;
    let sumResidSq = 0;
    let sumResidFourth = 0;
    let prevX = logRate - params.targetMonthlyLogRate;

    for (let y = 0; y < numYears; y += 1) {
      let annualLogInflation = 0;
      for (let m = 0; m < 12; m += 1) {
        const step = stepMonthlyInflation(logRate, params, prng);
        expect(step.monthlyFactor).toBeGreaterThan(0);
        logRate = step.monthlyLogRate;
        annualLogInflation += logRate;

        const x = logRate - params.targetMonthlyLogRate;
        const resid = x - INFLATION_AR1_PERSISTENCE * prevX;
        sumX += x;
        sumXSq += x * x;
        sumLagProd += x * prevX;
        sumResidSq += resid * resid;
        sumResidFourth += resid * resid * resid * resid;
        prevX = x;
      }
      sumAnnual += annualLogInflation;
      sumAnnualSq += annualLogInflation * annualLogInflation;
    }

    const meanAnnual = sumAnnual / numYears;
    const annualStd = Math.sqrt(sumAnnualSq / numYears - meanAnnual * meanAnnual);
    const meanX = sumX / totalMonths;
    const varX = sumXSq / totalMonths - meanX * meanX;
    const lag1Corr = (sumLagProd / totalMonths - meanX * meanX) / varX;
    const residVar = sumResidSq / totalMonths;
    const residExcessKurtosis = sumResidFourth / totalMonths / (residVar * residVar) - 3;

    expect(Math.abs(meanAnnual - Math.log(1 + annualRate))).toBeLessThan(0.002);
    expect(Math.abs(annualStd - annualVol)).toBeLessThan(0.002);
    expect(Math.abs(lag1Corr - INFLATION_AR1_PERSISTENCE)).toBeLessThan(0.02);
    // Theoretical excess kurtosis for Student-t (df = 5) is 6 / (5 - 4) = 6.0 (strictly fat-tailed vs 0 for normal)
    expect(residExcessKurtosis).toBeGreaterThan(2.5);
  });
});
