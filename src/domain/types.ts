import type { InflationModel } from './inflation';
import type { RebalanceSchedule } from './rebalance';
import type { ReturnModel } from './returns';
import type { AllocationPeriod } from './schedule';
import { GOVERNMENT_BONDS_TAX_RATE, STOCKS_TAX_RATE } from './tax';

export type { InflationModel } from './inflation';
export type { RebalanceSchedule } from './rebalance';
export type { ReturnModel } from './returns';
export type { AllocationPeriod } from './schedule';
export type { BondsTaxProfile } from './tax';

export interface SimulationInput {
  readonly allocationSchedule: readonly AllocationPeriod[];
  readonly rebalanceOnPeriodChange: boolean;
  readonly initialLumpSumEur: number;
  readonly monthlyContributionEur: number;
  readonly indexContributionsToInflation: boolean;
  readonly rebalanceSchedule: RebalanceSchedule;
  readonly returnModel: ReturnModel;
  readonly inflationModel: InflationModel;
  readonly timeHorizonYears: number;
  readonly numPaths: number;
  readonly seed: number;
  readonly stocksExpectedReturn: number;
  readonly stocksVolatility: number;
  readonly bondsExpectedReturn: number;
  readonly bondsVolatility: number;
  readonly assetCorrelation: number;
  readonly inflationRate: number;
  readonly inflationVolatility: number;
  readonly stocksTaxRate: number;
  readonly bondsTaxRate: number;
}

export interface YearlyPercentilePoint {
  readonly year: number;
  readonly realP2_5: number;
  readonly realP5: number;
  readonly realP50: number;
  readonly realP95: number;
  readonly realP97_5: number;
  readonly nominalP50: number;
}

export interface SimulationAnalytics {
  readonly realIrrMedian: number;
  readonly realTwrCagrMedian: number;
  readonly nominalTwrCagrMedian: number;
  readonly portfolioVariance: number;
  readonly terminalWealthVariance: number;
  readonly maxDrawdownMedian: number;
  readonly timeToRecoveryMedianYears: number;
  readonly timeToRecoveryConditionalMeanYears: number | null;
  readonly unrecoveredPathsPct: number;
}

export interface YearlyAllocationPoint {
  readonly year: number;
  readonly realisedStocksWeight: number;
  readonly realisedBondsWeight: number;
  readonly targetStocksWeight: number;
}

export interface SimulationResult {
  readonly yearlySeries: readonly YearlyPercentilePoint[];
  readonly yearlyAllocation: readonly YearlyAllocationPoint[];
  readonly terminalRealMedian: number;
  readonly terminalNominalMedian: number;
  readonly analytics: SimulationAnalytics;
}

export const DEFAULT_SIMULATION_INPUT: SimulationInput = {
  allocationSchedule: [{ endYear: 20, targetStocksWeight: 0.6 }],
  rebalanceOnPeriodChange: true,
  initialLumpSumEur: 100_000,
  monthlyContributionEur: 0,
  indexContributionsToInflation: false,
  rebalanceSchedule: 'buy-and-hold',
  returnModel: 'gbm',
  inflationModel: 'constant',
  timeHorizonYears: 20,
  numPaths: 5_000,
  seed: 42,
  stocksExpectedReturn: 0.07,
  stocksVolatility: 0.16,
  bondsExpectedReturn: 0.03,
  bondsVolatility: 0.05,
  assetCorrelation: 0.0,
  inflationRate: 0.02,
  inflationVolatility: 0.015,
  stocksTaxRate: STOCKS_TAX_RATE,
  bondsTaxRate: GOVERNMENT_BONDS_TAX_RATE,
};
