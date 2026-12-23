export interface AllocationPeriod {
  readonly endYear: number;
  readonly targetStocksWeight: number;
}

export interface YearlyTargetLookup {
  readonly targetStocksByYear: Float64Array;
  readonly isBoundaryByYear: Uint8Array;
}

const DEFENSIVE_STEP_PCT = 20;

function isValidWeight(weight: number): boolean {
  return Number.isFinite(weight) && weight >= 0 && weight <= 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getPeriodStartYear(
  schedule: readonly AllocationPeriod[],
  index: number,
): number {
  return index === 0 ? 1 : schedule[index - 1]!.endYear + 1;
}

export function getMinHorizonYears(schedule: readonly AllocationPeriod[]): number {
  return getPeriodStartYear(schedule, schedule.length - 1);
}

export function isValidAllocationSchedule(
  schedule: readonly AllocationPeriod[],
  timeHorizonYears: number,
): boolean {
  if (schedule.length === 0) {
    return false;
  }

  let prevEndYear = 0;
  for (const period of schedule) {
    if (
      !Number.isInteger(period.endYear) ||
      period.endYear <= prevEndYear ||
      !isValidWeight(period.targetStocksWeight)
    ) {
      return false;
    }
    prevEndYear = period.endYear;
  }

  return prevEndYear === timeHorizonYears;
}

export function buildYearlyTargets(
  schedule: readonly AllocationPeriod[],
  timeHorizonYears: number,
): YearlyTargetLookup {
  const targetStocksByYear = new Float64Array(timeHorizonYears);
  const isBoundaryByYear = new Uint8Array(timeHorizonYears);

  let startYearIndex = 0;
  for (let periodIndex = 0; periodIndex < schedule.length; periodIndex += 1) {
    const period = schedule[periodIndex]!;
    if (periodIndex > 0) {
      isBoundaryByYear[startYearIndex] = 1;
    }
    targetStocksByYear.fill(period.targetStocksWeight, startYearIndex, period.endYear);
    startYearIndex = period.endYear;
  }

  return { targetStocksByYear, isBoundaryByYear };
}

function findLastSplittableIndex(schedule: readonly AllocationPeriod[]): number {
  for (let index = schedule.length - 1; index >= 0; index -= 1) {
    const startYear = getPeriodStartYear(schedule, index);
    if (schedule[index]!.endYear - startYear >= 1) {
      return index;
    }
  }
  return -1;
}

export function canAddAllocationPeriod(schedule: readonly AllocationPeriod[]): boolean {
  return findLastSplittableIndex(schedule) !== -1;
}

export function addAllocationPeriod(
  schedule: readonly AllocationPeriod[],
): readonly AllocationPeriod[] {
  const splitIndex = findLastSplittableIndex(schedule);
  if (splitIndex === -1) {
    return schedule;
  }

  const target = schedule[splitIndex]!;
  const startYear = getPeriodStartYear(schedule, splitIndex);
  const duration = target.endYear - startYear + 1;
  const firstEndYear = startYear + Math.floor(duration / 2) - 1;
  const defensiveWeight =
    Math.max(0, Math.round(target.targetStocksWeight * 100) - DEFENSIVE_STEP_PCT) / 100;

  return [
    ...schedule.slice(0, splitIndex),
    { endYear: firstEndYear, targetStocksWeight: target.targetStocksWeight },
    { endYear: target.endYear, targetStocksWeight: defensiveWeight },
    ...schedule.slice(splitIndex + 1),
  ];
}

export function updatePeriodEndYear(
  schedule: readonly AllocationPeriod[],
  index: number,
  endYear: number,
): readonly AllocationPeriod[] {
  if (index < 0 || index >= schedule.length - 1) {
    return schedule;
  }

  const startYear = getPeriodStartYear(schedule, index);
  const maxEndYear = schedule[index + 1]!.endYear - 1;
  const clampedEndYear = clamp(Math.round(endYear), startYear, maxEndYear);

  return schedule.map((period, currentIndex) =>
    currentIndex === index ? { ...period, endYear: clampedEndYear } : period,
  );
}

export function updatePeriodStocksWeight(
  schedule: readonly AllocationPeriod[],
  index: number,
  targetStocksWeight: number,
): readonly AllocationPeriod[] {
  if (index < 0 || index >= schedule.length) {
    return schedule;
  }

  const clampedWeight = clamp(targetStocksWeight, 0, 1);
  return schedule.map((period, currentIndex) =>
    currentIndex === index ? { ...period, targetStocksWeight: clampedWeight } : period,
  );
}

export function deleteAllocationPeriod(
  schedule: readonly AllocationPeriod[],
  index: number,
): readonly AllocationPeriod[] {
  if (schedule.length <= 1 || index < 0 || index >= schedule.length) {
    return schedule;
  }

  if (index === 0) {
    return schedule.slice(1);
  }

  const removedEndYear = schedule[index]!.endYear;
  return schedule
    .map((period, currentIndex) =>
      currentIndex === index - 1 ? { ...period, endYear: removedEndYear } : period,
    )
    .filter((_, currentIndex) => currentIndex !== index);
}

export function resizeScheduleHorizon(
  schedule: readonly AllocationPeriod[],
  newHorizonYears: number,
): readonly AllocationPeriod[] {
  const lastIndex = schedule.length - 1;
  const minHorizon = getMinHorizonYears(schedule);
  const clampedHorizon = Math.max(minHorizon, Math.round(newHorizonYears));

  return schedule.map((period, index) =>
    index === lastIndex ? { ...period, endYear: clampedHorizon } : period,
  );
}
