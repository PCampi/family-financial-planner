import { DEFAULT_SIMULATION_INPUT, type SimulationInput } from '../domain/types';

export interface TracerScenario {
  readonly stocksPct: number;
  readonly lumpSumEur: number;
  readonly horizonYears: number;
  readonly seed: number;
}

export const SCENARIO_BOUNDS = {
  stocksPct: { min: 0, max: 100 },
  lumpSumEur: { min: 1_000, max: 100_000_000 },
  horizonYears: { min: 1, max: 60 },
} as const;

export const DEFAULT_TRACER_SCENARIO: TracerScenario = {
  stocksPct: Math.round(DEFAULT_SIMULATION_INPUT.targetStocksWeight * 100),
  lumpSumEur: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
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
  const horizonYears = clamp(
    parseIntegerParam(params, 'horizon', DEFAULT_TRACER_SCENARIO.horizonYears),
    SCENARIO_BOUNDS.horizonYears.min,
    SCENARIO_BOUNDS.horizonYears.max,
  );
  const seed = parseIntegerParam(params, 'seed', DEFAULT_TRACER_SCENARIO.seed);

  return { stocksPct, lumpSumEur, horizonYears, seed };
}

export function serializeScenarioToSearch(scenario: TracerScenario): string {
  const params = new URLSearchParams({
    stocks: String(scenario.stocksPct),
    lumpSum: String(scenario.lumpSumEur),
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
    timeHorizonYears: scenario.horizonYears,
    seed: scenario.seed,
  };
}
