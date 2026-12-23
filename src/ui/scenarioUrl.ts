import {
  DEFAULT_SIMULATION_INPUT,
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
  readonly horizonYears: number;
  readonly seed: number;
}

export const SCENARIO_BOUNDS = {
  stocksPct: { min: 0, max: 100 },
  lumpSumEur: { min: 0, max: 100_000_000 },
  monthlyContributionEur: { min: 0, max: 1_000_000 },
  inflationVolatilityPct: { min: 0, max: 25 },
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseScenarioFromSearch(search: string): TracerScenario {
  const params = new URLSearchParams(search);

  const stocksPct = clamp(
    parseNumberParam(params, 'stocks', DEFAULT_TRACER_SCENARIO.stocksPct),
    SCENARIO_BOUNDS.stocksPct.min,
    SCENARIO_BOUNDS.stocksPct.max,
  );
  const lumpSumEur = clamp(
    parseNumberParam(params, 'lumpSum', DEFAULT_TRACER_SCENARIO.lumpSumEur),
    SCENARIO_BOUNDS.lumpSumEur.min,
    SCENARIO_BOUNDS.lumpSumEur.max,
  );
  const monthlyContributionEur = clamp(
    parseNumberParam(params, 'monthly', DEFAULT_TRACER_SCENARIO.monthlyContributionEur),
    SCENARIO_BOUNDS.monthlyContributionEur.min,
    SCENARIO_BOUNDS.monthlyContributionEur.max,
  );
  const indexContributionsToInflation = parseBooleanParam(params, 'indexInflation');
  const rebalanceSchedule = parseEnumParam(
    params,
    'rebalance',
    REBALANCE_VALUES,
    DEFAULT_TRACER_SCENARIO.rebalanceSchedule,
  );
  const returnModel = parseEnumParam(
    params,
    'returnModel',
    RETURN_MODEL_VALUES,
    DEFAULT_TRACER_SCENARIO.returnModel,
  );
  const inflationModel = parseEnumParam(
    params,
    'inflationModel',
    INFLATION_MODEL_VALUES,
    DEFAULT_TRACER_SCENARIO.inflationModel,
  );
  const inflationVolatilityPct = clamp(
    parseNumberParam(
      params,
      'inflationVol',
      DEFAULT_TRACER_SCENARIO.inflationVolatilityPct,
      1,
    ),
    SCENARIO_BOUNDS.inflationVolatilityPct.min,
    SCENARIO_BOUNDS.inflationVolatilityPct.max,
  );
  const horizonYears = clamp(
    parseNumberParam(params, 'horizon', DEFAULT_TRACER_SCENARIO.horizonYears),
    SCENARIO_BOUNDS.horizonYears.min,
    SCENARIO_BOUNDS.horizonYears.max,
  );
  const seed = parseNumberParam(params, 'seed', DEFAULT_TRACER_SCENARIO.seed);

  return {
    stocksPct,
    lumpSumEur,
    monthlyContributionEur,
    indexContributionsToInflation,
    rebalanceSchedule,
    returnModel,
    inflationModel,
    inflationVolatilityPct,
    horizonYears,
    seed,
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
    timeHorizonYears: scenario.horizonYears,
    seed: scenario.seed,
  };
}
