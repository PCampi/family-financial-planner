import { isValidAllocationSchedule } from '../domain/schedule';
import { runSimulation } from '../domain/simulate';
import type {
  AllocationPeriod,
  InflationModel,
  RebalanceSchedule,
  ReturnModel,
  SimulationAnalytics,
  SimulationInput,
  SimulationResult,
  YearlyAllocationPoint,
  YearlyPercentilePoint,
} from '../domain/types';

export interface WorkerRequest {
  readonly requestId: number;
  readonly input: SimulationInput;
}

export type WorkerResponse =
  | {
      readonly requestId: number;
      readonly ok: true;
      readonly result: SimulationResult;
    }
  | {
      readonly requestId: number;
      readonly ok: false;
      readonly error: string;
    };

type ValidationRule<T> = readonly [keyof T & string, (value: unknown) => boolean];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const VALID_REBALANCE_SCHEDULES: ReadonlySet<string> = new Set<RebalanceSchedule>([
  'buy-and-hold',
  'annual',
  'monthly',
]);

const VALID_RETURN_MODELS: ReadonlySet<string> = new Set<ReturnModel>([
  'gbm',
  'student-t-mild',
  'student-t-moderate',
  'student-t-severe',
]);

const VALID_INFLATION_MODELS: ReadonlySet<string> = new Set<InflationModel>([
  'constant',
  'stochastic-t',
]);

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isOneOf(validValues: ReadonlySet<string>): (value: unknown) => boolean {
  return (value) => typeof value === 'string' && validValues.has(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeOrInfinity(value: unknown): value is number {
  return value === Number.POSITIVE_INFINITY || isNonNegativeNumber(value);
}

function isNullableNonNegativeNumber(value: unknown): value is number | null {
  return value === null || isNonNegativeNumber(value);
}

function isPositiveInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 1;
}

function isNumberInRange(min: number, max: number): (value: unknown) => boolean {
  return (value) => isFiniteNumber(value) && value >= min && value <= max;
}

function isNumberGreaterThan(minExclusive: number): (value: unknown) => boolean {
  return (value) => isFiniteNumber(value) && value > minExclusive;
}

function isAllocationPeriod(value: unknown): value is AllocationPeriod {
  return (
    isRecord(value) &&
    isPositiveInteger(value.endYear) &&
    isNumberInRange(0, 1)(value.targetStocksWeight)
  );
}

function isAllocationPeriodArray(value: unknown): value is readonly AllocationPeriod[] {
  return Array.isArray(value) && value.every(isAllocationPeriod);
}

function validateRecord<T>(value: unknown, rules: ReadonlyArray<ValidationRule<T>>): T | null {
  if (!isRecord(value)) {
    return null;
  }
  for (const [key, isValid] of rules) {
    if (!isValid(value[key])) {
      return null;
    }
  }
  return value as unknown as T;
}

const SIMULATION_INPUT_RULES: ReadonlyArray<ValidationRule<SimulationInput>> = [
  ['allocationSchedule', isAllocationPeriodArray],
  ['rebalanceOnPeriodChange', isBoolean],
  ['initialLumpSumEur', isNonNegativeNumber],
  ['monthlyContributionEur', isNonNegativeNumber],
  ['indexContributionsToInflation', isBoolean],
  ['rebalanceSchedule', isOneOf(VALID_REBALANCE_SCHEDULES)],
  ['returnModel', isOneOf(VALID_RETURN_MODELS)],
  ['inflationModel', isOneOf(VALID_INFLATION_MODELS)],
  ['timeHorizonYears', isPositiveInteger],
  ['numPaths', isPositiveInteger],
  ['seed', isFiniteNumber],
  ['stocksExpectedReturn', isNumberGreaterThan(-1)],
  ['stocksVolatility', isNonNegativeNumber],
  ['bondsExpectedReturn', isNumberGreaterThan(-1)],
  ['bondsVolatility', isNonNegativeNumber],
  ['assetCorrelation', isNumberInRange(-1, 1)],
  ['inflationRate', isNumberGreaterThan(-1)],
  ['inflationVolatility', isNonNegativeNumber],
  ['stocksTaxRate', isNumberInRange(0, 1)],
  ['bondsTaxRate', isNumberInRange(0, 1)],
];

const SIMULATION_ANALYTICS_RULES: ReadonlyArray<ValidationRule<SimulationAnalytics>> = [
  ['realIrrMedian', isFiniteNumber],
  ['realTwrCagrMedian', isFiniteNumber],
  ['nominalTwrCagrMedian', isFiniteNumber],
  ['portfolioVariance', isNonNegativeNumber],
  ['terminalWealthVariance', isNonNegativeNumber],
  ['maxDrawdownMedian', isNumberInRange(0, 1)],
  ['timeToRecoveryMedianYears', isNonNegativeOrInfinity],
  ['timeToRecoveryP90Years', isNonNegativeOrInfinity],
  ['timeToRecoveryP95Years', isNonNegativeOrInfinity],
  ['timeToRecoveryConditionalMeanYears', isNullableNonNegativeNumber],
  ['unrecoveredPathsPct', isNumberInRange(0, 100)],
];

const YEARLY_POINT_KEYS: readonly (keyof YearlyPercentilePoint)[] = [
  'year',
  'realP2_5',
  'realP5',
  'realP50',
  'realP95',
  'realP97_5',
  'nominalP50',
];

function isYearlyPoint(value: unknown): value is YearlyPercentilePoint {
  return isRecord(value) && YEARLY_POINT_KEYS.every((key) => isFiniteNumber(value[key]));
}

const isUnitWeight = isNumberInRange(0, 1);

function isYearlyAllocationPoint(value: unknown): value is YearlyAllocationPoint {
  return (
    isRecord(value) &&
    isNonNegativeNumber(value.year) &&
    isUnitWeight(value.realisedStocksWeight) &&
    isUnitWeight(value.realisedBondsWeight) &&
    isUnitWeight(value.targetStocksWeight)
  );
}

function parseSimulationResult(value: unknown): SimulationResult | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.yearlySeries) ||
    !value.yearlySeries.every(isYearlyPoint) ||
    !Array.isArray(value.yearlyAllocation) ||
    !value.yearlyAllocation.every(isYearlyAllocationPoint) ||
    !isFiniteNumber(value.terminalRealMedian) ||
    !isFiniteNumber(value.terminalNominalMedian)
  ) {
    return null;
  }

  const analytics = validateRecord(value.analytics, SIMULATION_ANALYTICS_RULES);
  if (!analytics) {
    return null;
  }

  return {
    yearlySeries: value.yearlySeries,
    yearlyAllocation: value.yearlyAllocation,
    terminalRealMedian: value.terminalRealMedian,
    terminalNominalMedian: value.terminalNominalMedian,
    analytics,
  };
}

export function parseWorkerRequest(data: unknown): WorkerRequest | null {
  if (!isRecord(data) || !isPositiveInteger(data.requestId)) {
    return null;
  }

  const input = validateRecord(data.input, SIMULATION_INPUT_RULES);
  if (!input || !isValidAllocationSchedule(input.allocationSchedule, input.timeHorizonYears)) {
    return null;
  }

  return { requestId: data.requestId, input };
}

export function parseWorkerResponse(data: unknown): WorkerResponse | null {
  if (
    !isRecord(data) ||
    !isNonNegativeNumber(data.requestId) ||
    !Number.isInteger(data.requestId)
  ) {
    return null;
  }

  if (data.ok === true) {
    const result = parseSimulationResult(data.result);
    return result ? { requestId: data.requestId, ok: true, result } : null;
  }

  if (data.ok === false && typeof data.error === 'string') {
    return { requestId: data.requestId, ok: false, error: data.error };
  }

  return null;
}

export function isLatestResponse(response: WorkerResponse, activeRequestId: number): boolean {
  return response.requestId === activeRequestId;
}

export function handleWorkerMessage(
  data: unknown,
  execute: (input: SimulationInput) => SimulationResult = runSimulation,
): WorkerResponse {
  const request = parseWorkerRequest(data);
  if (!request) {
    const fallbackId =
      isRecord(data) && isPositiveInteger(data.requestId) ? data.requestId : 0;
    return { requestId: fallbackId, ok: false, error: 'Invalid simulation request' };
  }

  try {
    return { requestId: request.requestId, ok: true, result: execute(request.input) };
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : 'Simulation failed';
    return { requestId: request.requestId, ok: false, error };
  }
}
