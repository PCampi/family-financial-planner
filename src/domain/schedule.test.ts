import { describe, expect, it } from 'vitest';
import {
  addAllocationPeriod,
  buildYearlyTargets,
  canAddAllocationPeriod,
  deleteAllocationPeriod,
  getMinHorizonYears,
  getPeriodStartYear,
  isValidAllocationSchedule,
  resizeScheduleHorizon,
  updatePeriodEndYear,
  updatePeriodStocksWeight,
  type AllocationPeriod,
} from './schedule';

describe('isValidAllocationSchedule', () => {
  it('accepts valid single-period and multi-period gapless schedules', () => {
    expect(isValidAllocationSchedule([{ endYear: 1, targetStocksWeight: 0.5 }], 1)).toBe(true);
    expect(isValidAllocationSchedule([{ endYear: 20, targetStocksWeight: 0.6 }], 20)).toBe(true);
    expect(
      isValidAllocationSchedule(
        [
          { endYear: 1, targetStocksWeight: 1 },
          { endYear: 15, targetStocksWeight: 0.5 },
          { endYear: 20, targetStocksWeight: 0 },
        ],
        20,
      ),
    ).toBe(true);
  });

  it('rejects empty schedules, non-positive horizons, non-increasing endYears, mismatched horizons, and invalid weights', () => {
    expect(isValidAllocationSchedule([], 20)).toBe(false);
    expect(isValidAllocationSchedule([], 0)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 0, targetStocksWeight: 0.6 }], 0)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 1, targetStocksWeight: 0.6 }], 1.5)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 19, targetStocksWeight: 0.6 }], 20)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 20.5, targetStocksWeight: 0.6 }], 20)).toBe(false);
    expect(
      isValidAllocationSchedule(
        [
          { endYear: 10, targetStocksWeight: 0.8 },
          { endYear: 10, targetStocksWeight: 0.4 },
          { endYear: 20, targetStocksWeight: 0.2 },
        ],
        20,
      ),
    ).toBe(false);
    expect(
      isValidAllocationSchedule(
        [
          { endYear: 12, targetStocksWeight: 0.8 },
          { endYear: 10, targetStocksWeight: 0.4 },
          { endYear: 20, targetStocksWeight: 0.2 },
        ],
        20,
      ),
    ).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 20, targetStocksWeight: -0.01 }], 20)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 20, targetStocksWeight: 1.01 }], 20)).toBe(false);
    expect(isValidAllocationSchedule([{ endYear: 20, targetStocksWeight: Number.NaN }], 20)).toBe(
      false,
    );
  });
});

describe('getPeriodStartYear and getMinHorizonYears', () => {
  it('derives contiguous start years starting at 1 and min horizon from final period start', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.6 },
      { endYear: 20, targetStocksWeight: 0.3 },
    ];
    expect(getPeriodStartYear(schedule, 0)).toBe(1);
    expect(getPeriodStartYear(schedule, 1)).toBe(11);
    expect(getPeriodStartYear(schedule, 2)).toBe(16);
    expect(getMinHorizonYears(schedule)).toBe(16);
  });

  it('returns 1 as minimum horizon for single-period schedules', () => {
    expect(getMinHorizonYears([{ endYear: 20, targetStocksWeight: 0.6 }])).toBe(1);
  });
});

describe('buildYearlyTargets', () => {
  it('maps each 0-indexed simulation year to its target weight and marks only post-year-0 period transitions', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 2, targetStocksWeight: 0.8 },
      { endYear: 3, targetStocksWeight: 0.5 },
      { endYear: 5, targetStocksWeight: 0.2 },
    ];
    const { targetStocksByYear, isBoundaryByYear } = buildYearlyTargets(schedule, 5);

    expect(Array.from(targetStocksByYear)).toEqual([0.8, 0.8, 0.5, 0.2, 0.2]);
    expect(Array.from(isBoundaryByYear)).toEqual([0, 0, 1, 1, 0]);
  });
});

describe('addAllocationPeriod and canAddAllocationPeriod', () => {
  it('splits the last splittable period roughly in half with a -20pp defensive default floored at 0', () => {
    const one: readonly AllocationPeriod[] = [{ endYear: 20, targetStocksWeight: 0.6 }];
    expect(canAddAllocationPeriod(one)).toBe(true);
    const two = addAllocationPeriod(one);
    expect(two).toEqual([
      { endYear: 10, targetStocksWeight: 0.6 },
      { endYear: 20, targetStocksWeight: 0.4 },
    ]);

    const three = addAllocationPeriod(two);
    expect(three).toEqual([
      { endYear: 10, targetStocksWeight: 0.6 },
      { endYear: 15, targetStocksWeight: 0.4 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ]);

    const lowWeight: readonly AllocationPeriod[] = [{ endYear: 5, targetStocksWeight: 0.1 }];
    expect(addAllocationPeriod(lowWeight)).toEqual([
      { endYear: 2, targetStocksWeight: 0.1 },
      { endYear: 5, targetStocksWeight: 0 },
    ]);

    // Minimum splittable duration of exactly 2 years (endYear - startYear === 1)
    const twoYear: readonly AllocationPeriod[] = [{ endYear: 2, targetStocksWeight: 0.6 }];
    expect(canAddAllocationPeriod(twoYear)).toBe(true);
    expect(addAllocationPeriod(twoYear)).toEqual([
      { endYear: 1, targetStocksWeight: 0.6 },
      { endYear: 2, targetStocksWeight: 0.4 },
    ]);
  });

  it('falls back to the nearest earlier splittable period when the last period is 1 year long', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 4, targetStocksWeight: 0.8 },
      { endYear: 5, targetStocksWeight: 0.3 },
    ];
    expect(canAddAllocationPeriod(schedule)).toBe(true);
    expect(addAllocationPeriod(schedule)).toEqual([
      { endYear: 2, targetStocksWeight: 0.8 },
      { endYear: 4, targetStocksWeight: 0.6 },
      { endYear: 5, targetStocksWeight: 0.3 },
    ]);
  });

  it('reports false and returns unchanged schedule when every period is 1 year long', () => {
    const full: readonly AllocationPeriod[] = [
      { endYear: 1, targetStocksWeight: 0.8 },
      { endYear: 2, targetStocksWeight: 0.4 },
    ];
    expect(canAddAllocationPeriod(full)).toBe(false);
    expect(addAllocationPeriod(full)).toBe(full);
  });
});

describe('updatePeriodEndYear and updatePeriodStocksWeight', () => {
  it('clamps non-final endYear to [startYear, nextPeriod.endYear - 1] and ignores final period', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.5 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ];

    expect(updatePeriodEndYear(schedule, 0, 12)).toEqual([
      { endYear: 12, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.5 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ]);
    expect(updatePeriodEndYear(schedule, 0, 0)[0]!.endYear).toBe(1);
    expect(updatePeriodEndYear(schedule, 0, 15)[0]!.endYear).toBe(14);
    expect(updatePeriodEndYear(schedule, 1, 9)[1]!.endYear).toBe(11);
    expect(updatePeriodEndYear(schedule, 1, 20)[1]!.endYear).toBe(19);
    expect(updatePeriodEndYear(schedule, 2, 18)).toBe(schedule);
  });

  it('updates a period stocks weight clamped to [0, 1]', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.3 },
    ];
    expect(updatePeriodStocksWeight(schedule, 1, 0.45)[1]!.targetStocksWeight).toBe(0.45);
    expect(updatePeriodStocksWeight(schedule, 0, 1.5)[0]!.targetStocksWeight).toBe(1);
    expect(updatePeriodStocksWeight(schedule, 0, -0.2)[0]!.targetStocksWeight).toBe(0);
    expect(updatePeriodStocksWeight(schedule, -1, 0.5)).toBe(schedule);
    expect(updatePeriodStocksWeight(schedule, 2, 0.5)).toBe(schedule);
  });
});

describe('deleteAllocationPeriod', () => {
  it('merges deleted middle or final period into preceding period and period 0 into period 1', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.5 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ];

    expect(deleteAllocationPeriod(schedule, 0)).toEqual([
      { endYear: 15, targetStocksWeight: 0.5 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ]);
    expect(deleteAllocationPeriod(schedule, 1)).toEqual([
      { endYear: 15, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.2 },
    ]);
    expect(deleteAllocationPeriod(schedule, 2)).toEqual([
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.5 },
    ]);
  });

  it('does not delete when only one period remains or index is out of bounds', () => {
    const single: readonly AllocationPeriod[] = [{ endYear: 20, targetStocksWeight: 0.6 }];
    expect(deleteAllocationPeriod(single, 0)).toBe(single);
    const pair: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.4 },
    ];
    expect(deleteAllocationPeriod(pair, -1)).toBe(pair);
    expect(deleteAllocationPeriod(pair, 2)).toBe(pair);
  });
});

describe('resizeScheduleHorizon', () => {
  it('extends final period when increasing horizon and floors shrinking at final period startYear', () => {
    const schedule: readonly AllocationPeriod[] = [
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 20, targetStocksWeight: 0.3 },
    ];

    expect(resizeScheduleHorizon(schedule, 25)).toEqual([
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 25, targetStocksWeight: 0.3 },
    ]);
    expect(resizeScheduleHorizon(schedule, 15)).toEqual([
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.3 },
    ]);
    // Shrinking below final period startYear (11) floors at 11
    expect(resizeScheduleHorizon(schedule, 8)).toEqual([
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 11, targetStocksWeight: 0.3 },
    ]);
  });
});
