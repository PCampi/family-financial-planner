import {
  DEFAULT_SIMULATION_INPUT,
  type RebalanceSchedule,
  type SimulationInput,
} from '../domain/types';

export interface TracerScenario {
  readonly stocksPct: number;
  readonly lumpSumEur: number;
  readonly monthlyContributionEur: number;
  readonly indexContributionsToInflation: boolean;
  readonly rebalanceSchedule: RebalanceSchedule;
  readonly horizonYears: number;
  readonly seed: number;
}

export const SCENARIO_BOUNDS = {
  stocksPct: { min: 0, max: 100 },
  lumpSumEur: { min: 0, max: 100_000_000 },
  monthlyContributionEur: { min: 0, max: 1_000_000 },
  horizonYears: { min: 1, max: 60 },
} as const;

export const DEFAULT_TRACER_SCENARIO: TracerScenario = {
  stocksPct: Math.round(DEFAULT_SIMULATION_INPUT.targetStocksWeight * 100),
  lumpSumEur: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
  monthlyContributionEur: DEFAULT_SIMULATION_INPUT.monthlyContributionEur,
  indexContributionsToInflation: DEFAULT_SIMULATION_INPUT.indexContributionsToInflation,
  rebalanceSchedule: DEFAULT_SIMULATION_INPUT.rebalanceSchedule,
  horizonYears: DEFAULT_SIMULATION_INPUT.timeHorizonYears,
  seed: DEFAULT_SIMULATION_INPUT.seed,
};

function parseIntegerParam(
  params: URLSearchParams,
  key: string,
  fallback: number,
): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

function parseBooleanParam(params: URLSearchParams, key: string): boolean {
  return params.get(key) === '1';
}

function parseRebalanceParam(params: URLSearchParams): RebalanceSchedule {
  const raw = params.get('rebalance');
  if (raw === 'annual' || raw === 'monthly' || raw === 'buy-and-hold') {
    return raw;
  }
  return DEFAULT_TRACER_SCENARIO.rebalanceSchedule;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseScenarioFromSearch(search: string): TracerScenario {
  const params = new URLSearchParams(search);

  const stocksPct = clamp(
    parseIntegerParam(params, 'stocks', DEFAULT_TRACER_SCENARIO.stocksPct),
    SCENARIO_BOUNDS.stocksPct.min,
    SCENARIO_BOUNDS.stocksPct.max,
  );
  const lumpSumEur = clamp(
    parseIntegerParam(params, 'lumpSum', DEFAULT_TRACER_SCENARIO.lumpSumEur),
    SCENARIO_BOUNDS.lumpSumEur.min,
    SCENARIO_BOUNDS.lumpSumEur.max,
  );
  const monthlyContributionEur = clamp(
    parseIntegerParam(params, 'monthly', DEFAULT_TRACER_SCENARIO.monthlyContributionEur),
    SCENARIO_BOUNDS.monthlyContributionEur.min,
    SCENARIO_BOUNDS.monthlyContributionEur.max,
  );
  const indexContributionsToInflation = parseBooleanParam(params, 'indexInflation');
  const rebalanceSchedule = parseRebalanceParam(params);
  const horizonYears = clamp(
    parseIntegerParam(params, 'horizon', DEFAULT_TRACER_SCENARIO.horizonYears),
    SCENARIO_BOUNDS.horizonYears.min,
    SCENARIO_BOUNDS.horizonYears.max,
  );
  const seed = parseIntegerParam(params, 'seed', DEFAULT_TRACER_SCENARIO.seed);

  return {
    stocksPct,
    lumpSumEur,
    monthlyContributionEur,
    indexContributionsToInflation,
    rebalanceSchedule,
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
    timeHorizonYears: scenario.horizonYears,
    seed: scenario.seed,
  };
}
