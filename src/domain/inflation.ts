import type { SeededPrng } from './prng';
import { sampleChiSquared } from './returns';

export type InflationModel = 'constant' | 'stochastic-t';

export const INFLATION_AR1_PERSISTENCE = 0.9;
export const INFLATION_STUDENT_T_DF = 5;

const MONTHS_PER_YEAR = 12;

export interface MonthlyInflationParams {
  readonly model: InflationModel;
  readonly targetMonthlyLogRate: number;
  readonly constantMonthlyFactor: number;
  readonly persistence: number;
  readonly innovationStdDev: number;
}

export interface MonthlyInflationStep {
  readonly monthlyLogRate: number;
  readonly monthlyFactor: number;
}

function computeAnnualVarianceMultiplier(persistence: number): number {
  const oneMinusPhi = 1 - persistence;
  const lagWeightedSum =
    (persistence * (MONTHS_PER_YEAR * oneMinusPhi - (1 - persistence ** MONTHS_PER_YEAR))) /
    (oneMinusPhi * oneMinusPhi);
  return MONTHS_PER_YEAR + 2 * lagWeightedSum;
}

export function createMonthlyInflationParams(
  model: InflationModel,
  annualInflationRate: number,
  annualInflationVolatility: number,
): MonthlyInflationParams {
  const targetMonthlyLogRate = Math.log(1 + annualInflationRate) / MONTHS_PER_YEAR;
  const constantMonthlyFactor = (1 + annualInflationRate) ** (1 / MONTHS_PER_YEAR);
  const persistence = INFLATION_AR1_PERSISTENCE;
  const varianceMultiplier = computeAnnualVarianceMultiplier(persistence);
  const innovationStdDev =
    annualInflationVolatility * Math.sqrt((1 - persistence * persistence) / varianceMultiplier);

  return {
    model,
    targetMonthlyLogRate,
    constantMonthlyFactor,
    persistence,
    innovationStdDev,
  };
}

export function stepMonthlyInflation(
  currentMonthlyLogRate: number,
  params: MonthlyInflationParams,
  prng: SeededPrng,
): MonthlyInflationStep {
  if (params.model === 'constant') {
    return {
      monthlyLogRate: params.targetMonthlyLogRate,
      monthlyFactor: params.constantMonthlyFactor,
    };
  }

  const [z] = prng.nextStandardNormalPair();
  const chiSq = sampleChiSquared(prng, INFLATION_STUDENT_T_DF);
  const shock = z * Math.sqrt((INFLATION_STUDENT_T_DF - 2) / chiSq);
  const deviation = currentMonthlyLogRate - params.targetMonthlyLogRate;
  const monthlyLogRate =
    params.targetMonthlyLogRate + params.persistence * deviation + params.innovationStdDev * shock;

  return {
    monthlyLogRate,
    monthlyFactor: Math.exp(monthlyLogRate),
  };
}
