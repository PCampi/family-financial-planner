import { BONDS_TAX_RATES } from '../domain/tax';
import {
  DEFAULT_SIMULATION_INPUT,
  type BondsTaxProfile,
  type InflationModel,
  type RebalanceSchedule,
  type ReturnModel,
  type SimulationInput,
} from '../domain/types';

export interface TracerScenario {
  readonly stocksPct: number;
  readonly lumpSumEur: number;
  readonly monthlyContributionEur: number;
  readonly indexContributionsToInflation: boolean;
  readonly rebalanceSchedule: RebalanceSchedule;
  readonly returnModel: ReturnModel;
  readonly inflationModel: InflationModel;
  readonly inflationVolatilityPct: number;
  readonly stocksReturnPct: number;
  readonly stocksVolatilityPct: number;
  readonly bondsReturnPct: number;
  readonly bondsVolatilityPct: number;
  readonly assetCorrelation: number;
  readonly inflationRatePct: number;
  readonly bondsTaxProfile: BondsTaxProfile;
  readonly numPaths: number;
  readonly horizonYears: number;
  readonly seed: number;
}

export const SCENARIO_BOUNDS = {
  stocksPct: { min: 0, max: 100 },
  lumpSumEur: { min: 0, max: 100_000_000 },
  monthlyContributionEur: { min: 0, max: 1_000_000 },
  inflationVolatilityPct: { min: 0, max: 25 },
  stocksReturnPct: { min: -20, max: 50 },
  stocksVolatilityPct: { min: 0, max: 100 },
  bondsReturnPct: { min: -10, max: 30 },
  bondsVolatilityPct: { min: 0, max: 100 },
  assetCorrelation: { min: -1, max: 1 },
  inflationRatePct: { min: -5, max: 25 },
  numPaths: { min: 5_000, max: 25_000 },
  horizonYears: { min: 1, max: 60 },
} as const;

export const DEFAULT_TRACER_SCENARIO: TracerScenario = {
  stocksPct: Math.round(DEFAULT_SIMULATION_INPUT.targetStocksWeight * 100),
  lumpSumEur: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
  monthlyContributionEur: DEFAULT_SIMULATION_INPUT.monthlyContributionEur,
  indexContributionsToInflation: DEFAULT_SIMULATION_INPUT.indexContributionsToInflation,
  rebalanceSchedule: DEFAULT_SIMULATION_INPUT.rebalanceSchedule,
  returnModel: DEFAULT_SIMULATION_INPUT.returnModel,
  inflationModel: DEFAULT_SIMULATION_INPUT.inflationModel,
  inflationVolatilityPct: Math.round(DEFAULT_SIMULATION_INPUT.inflationVolatility * 1000) / 10,
  stocksReturnPct: Math.round(DEFAULT_SIMULATION_INPUT.stocksExpectedReturn * 1000) / 10,
  stocksVolatilityPct: Math.round(DEFAULT_SIMULATION_INPUT.stocksVolatility * 1000) / 10,
  bondsReturnPct: Math.round(DEFAULT_SIMULATION_INPUT.bondsExpectedReturn * 1000) / 10,
  bondsVolatilityPct: Math.round(DEFAULT_SIMULATION_INPUT.bondsVolatility * 1000) / 10,
  assetCorrelation: DEFAULT_SIMULATION_INPUT.assetCorrelation,
  inflationRatePct: Math.round(DEFAULT_SIMULATION_INPUT.inflationRate * 1000) / 10,
  bondsTaxProfile: 'government',
  numPaths: DEFAULT_SIMULATION_INPUT.numPaths,
  horizonYears: DEFAULT_SIMULATION_INPUT.timeHorizonYears,
  seed: DEFAULT_SIMULATION_INPUT.seed,
};

const REBALANCE_VALUES: ReadonlySet<RebalanceSchedule> = new Set([
  'buy-and-hold',
  'annual',
  'monthly',
]);

const RETURN_MODEL_VALUES: ReadonlySet<ReturnModel> = new Set([
  'gbm',
  'student-t-mild',
  'student-t-moderate',
  'student-t-severe',
]);

const INFLATION_MODEL_VALUES: ReadonlySet<InflationModel> = new Set([
  'constant',
  'stochastic-t',
]);

const BONDS_TAX_PROFILE_VALUES: ReadonlySet<BondsTaxProfile> = new Set([
  'government',
  'corporate',
]);

function parseNumberParam(
  params: URLSearchParams,
  key: string,
  fallback: number,
  decimals = 0,
): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  const factor = 10 ** decimals;
  return Math.round(parsed * factor) / factor;
}

function parseBoundedNumberParam(
  params: URLSearchParams,
  key: string,
  fallback: number,
  bounds: { readonly min: number; readonly max: number },
  decimals = 0,
): number {
  const value = parseNumberParam(params, key, fallback, decimals);
  return Math.min(bounds.max, Math.max(bounds.min, value));
}

function parseBooleanParam(params: URLSearchParams, key: string): boolean {
  return params.get(key) === '1';
}

function parseEnumParam<T extends string>(
  params: URLSearchParams,
  key: string,
  validValues: ReadonlySet<T>,
  fallback: T,
): T {
  const raw = params.get(key);
  if (raw !== null && validValues.has(raw as T)) {
    return raw as T;
  }
  return fallback;
}

export function parseScenarioFromSearch(search: string): TracerScenario {
  const params = new URLSearchParams(search);
  const d = DEFAULT_TRACER_SCENARIO;
  const b = SCENARIO_BOUNDS;

  return {
    stocksPct: parseBoundedNumberParam(params, 'stocks', d.stocksPct, b.stocksPct),
    lumpSumEur: parseBoundedNumberParam(params, 'lumpSum', d.lumpSumEur, b.lumpSumEur),
    monthlyContributionEur: parseBoundedNumberParam(
      params,
      'monthly',
      d.monthlyContributionEur,
      b.monthlyContributionEur,
    ),
    indexContributionsToInflation: parseBooleanParam(params, 'indexInflation'),
    rebalanceSchedule: parseEnumParam(params, 'rebalance', REBALANCE_VALUES, d.rebalanceSchedule),
    returnModel: parseEnumParam(params, 'returnModel', RETURN_MODEL_VALUES, d.returnModel),
    inflationModel: parseEnumParam(
      params,
      'inflationModel',
      INFLATION_MODEL_VALUES,
      d.inflationModel,
    ),
    inflationVolatilityPct: parseBoundedNumberParam(
      params,
      'inflationVol',
      d.inflationVolatilityPct,
      b.inflationVolatilityPct,
      1,
    ),
    stocksReturnPct: parseBoundedNumberParam(
      params,
      'stocksRet',
      d.stocksReturnPct,
      b.stocksReturnPct,
      1,
    ),
    stocksVolatilityPct: parseBoundedNumberParam(
      params,
      'stocksVol',
      d.stocksVolatilityPct,
      b.stocksVolatilityPct,
      1,
    ),
    bondsReturnPct: parseBoundedNumberParam(
      params,
      'bondsRet',
      d.bondsReturnPct,
      b.bondsReturnPct,
      1,
    ),
    bondsVolatilityPct: parseBoundedNumberParam(
      params,
      'bondsVol',
      d.bondsVolatilityPct,
      b.bondsVolatilityPct,
      1,
    ),
    assetCorrelation: parseBoundedNumberParam(
      params,
      'corr',
      d.assetCorrelation,
      b.assetCorrelation,
      2,
    ),
    inflationRatePct: parseBoundedNumberParam(
      params,
      'inflation',
      d.inflationRatePct,
      b.inflationRatePct,
      1,
    ),
    bondsTaxProfile: parseEnumParam(params, 'bondsTax', BONDS_TAX_PROFILE_VALUES, d.bondsTaxProfile),
    numPaths: parseBoundedNumberParam(params, 'paths', d.numPaths, b.numPaths),
    horizonYears: parseBoundedNumberParam(params, 'horizon', d.horizonYears, b.horizonYears),
    seed: parseNumberParam(params, 'seed', d.seed),
  };
}

export function serializeScenarioToSearch(scenario: TracerScenario): string {
  const params = new URLSearchParams({
    stocks: String(scenario.stocksPct),
    lumpSum: String(scenario.lumpSumEur),
    monthly: String(scenario.monthlyContributionEur),
    indexInflation: scenario.indexContributionsToInflation ? '1' : '0',
    rebalance: scenario.rebalanceSchedule,
    returnModel: scenario.returnModel,
    inflationModel: scenario.inflationModel,
    inflationVol: String(scenario.inflationVolatilityPct),
    stocksRet: String(scenario.stocksReturnPct),
    stocksVol: String(scenario.stocksVolatilityPct),
    bondsRet: String(scenario.bondsReturnPct),
    bondsVol: String(scenario.bondsVolatilityPct),
    corr: String(scenario.assetCorrelation),
    inflation: String(scenario.inflationRatePct),
    bondsTax: scenario.bondsTaxProfile,
    paths: String(scenario.numPaths),
    horizon: String(scenario.horizonYears),
    seed: String(scenario.seed),
  });
  return `?${params.toString()}`;
}

export function scenarioToSimulationInput(scenario: TracerScenario): SimulationInput {
  return {
    ...DEFAULT_SIMULATION_INPUT,
    targetStocksWeight: scenario.stocksPct / 100,
    initialLumpSumEur: scenario.lumpSumEur,
    monthlyContributionEur: scenario.monthlyContributionEur,
    indexContributionsToInflation: scenario.indexContributionsToInflation,
    rebalanceSchedule: scenario.rebalanceSchedule,
    returnModel: scenario.returnModel,
    inflationModel: scenario.inflationModel,
    inflationVolatility: scenario.inflationVolatilityPct / 100,
    stocksExpectedReturn: scenario.stocksReturnPct / 100,
    stocksVolatility: scenario.stocksVolatilityPct / 100,
    bondsExpectedReturn: scenario.bondsReturnPct / 100,
    bondsVolatility: scenario.bondsVolatilityPct / 100,
    assetCorrelation: scenario.assetCorrelation,
    inflationRate: scenario.inflationRatePct / 100,
    bondsTaxRate: BONDS_TAX_RATES[scenario.bondsTaxProfile],
    numPaths: scenario.numPaths,
    timeHorizonYears: scenario.horizonYears,
    seed: scenario.seed,
  };
}
