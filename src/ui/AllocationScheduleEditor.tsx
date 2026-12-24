import {
  addAllocationPeriod,
  canAddAllocationPeriod,
  deleteAllocationPeriod,
  getPeriodStartYear,
  updatePeriodEndYear,
  updatePeriodStocksWeight,
} from '../domain/schedule';
import type { AllocationPeriod, RebalanceSchedule } from '../domain/types';
import { formatAllocationScheduleSummary } from './format';
import { NumberField } from './NumberField';
import { SCENARIO_BOUNDS } from './scenarioUrl';

export interface AllocationScheduleEditorProps {
  readonly schedule: readonly AllocationPeriod[];
  readonly rebalanceSchedule: RebalanceSchedule;
  readonly rebalanceOnPeriodChange: boolean;
  readonly onScheduleChange: (schedule: readonly AllocationPeriod[]) => void;
  readonly onRebalanceOnPeriodChange: (enabled: boolean) => void;
}

interface PeriodEndYearFieldProps {
  readonly periodNumber: number;
  readonly startYear: number;
  readonly endYear: number;
  readonly maxEndYear: number | null;
  readonly onChange: (nextEndYear: number) => void;
}

function PeriodEndYearField({
  periodNumber,
  startYear,
  endYear,
  maxEndYear,
  onChange,
}: PeriodEndYearFieldProps) {
  if (maxEndYear === null) {
    return null;
  }
  return (
    <div className="sm:col-span-3">
      <NumberField
        id={`period-${periodNumber}-end-year`}
        label={`Period ${periodNumber} End Year`}
        value={endYear}
        min={startYear}
        max={maxEndYear}
        step={1}
        onChange={onChange}
      />
    </div>
  );
}

interface DeletePeriodButtonProps {
  readonly visible: boolean;
  readonly periodNumber: number;
  readonly onDelete: () => void;
}

function DeletePeriodButton({ visible, periodNumber, onDelete }: DeletePeriodButtonProps) {
  if (!visible) {
    return null;
  }
  return (
    <div className="flex justify-end sm:col-span-2">
      <button
        type="button"
        aria-label={`Delete Period ${periodNumber}`}
        onClick={onDelete}
        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
      >
        Delete
      </button>
    </div>
  );
}

interface BoundaryRebalanceControlProps {
  readonly visible: boolean;
  readonly isScheduledRebalance: boolean;
  readonly rebalanceOnPeriodChange: boolean;
  readonly onChange: (enabled: boolean) => void;
}

const BOUNDARY_HINTS = {
  scheduled: 'Automatically covered by Annual/Monthly rebalancing at year boundaries.',
  manual:
    'When enabled, executes a one-time taxable rebalance when entering a new Allocation Period (off = cash-flow-only via new deposits).',
} as const;

function BoundaryRebalanceHint({ isScheduledRebalance }: { readonly isScheduledRebalance: boolean }) {
  return (
    <p className="text-xs text-slate-500">
      {BOUNDARY_HINTS[isScheduledRebalance ? 'scheduled' : 'manual']}
    </p>
  );
}

function BoundaryRebalanceCheckbox({
  isScheduledRebalance,
  rebalanceOnPeriodChange,
  onChange,
}: Omit<BoundaryRebalanceControlProps, 'visible'>) {
  const checked = isScheduledRebalance ? true : rebalanceOnPeriodChange;

  return (
    <div className="mt-3 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          id="rebalance-on-period-change"
          type="checkbox"
          checked={checked}
          disabled={isScheduledRebalance}
          onChange={(event) => onChange(event.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 disabled:opacity-60"
        />
        <label htmlFor="rebalance-on-period-change" className="text-sm text-slate-700">
          Rebalance on period change
        </label>
      </div>
      <BoundaryRebalanceHint isScheduledRebalance={isScheduledRebalance} />
    </div>
  );
}

function BoundaryRebalanceControl(props: BoundaryRebalanceControlProps) {
  if (!props.visible) {
    return null;
  }
  return <BoundaryRebalanceCheckbox {...props} />;
}

function ScheduleSummaryLine({ schedule }: { readonly schedule: readonly AllocationPeriod[] }) {
  if (schedule.length <= 1) {
    return null;
  }
  return (
    <p className="mt-0.5 text-xs text-slate-500">{formatAllocationScheduleSummary(schedule)}</p>
  );
}

interface PeriodSpanLabelProps {
  readonly startYear: number;
  readonly endYear: number;
  readonly hasNext: boolean;
}

function PeriodSpanLabel({ startYear, endYear, hasNext }: PeriodSpanLabelProps) {
  const text = hasNext
    ? `Starts Year ${startYear}`
    : `Years ${startYear}–${endYear} (ends at Time Horizon)`;
  return <p className="mt-1 text-xs text-slate-600">{text}</p>;
}

interface PeriodRowProps {
  readonly period: AllocationPeriod;
  readonly index: number;
  readonly schedule: readonly AllocationPeriod[];
  readonly onScheduleChange: (schedule: readonly AllocationPeriod[]) => void;
}

function resolvePeriodLayout(nextPeriod: AllocationPeriod | undefined): {
  readonly maxEndYear: number | null;
  readonly stocksColClass: string;
} {
  if (!nextPeriod) {
    return { maxEndYear: null, stocksColClass: 'sm:col-span-6' };
  }
  return { maxEndYear: nextPeriod.endYear - 1, stocksColClass: 'sm:col-span-3' };
}

function PeriodRow({ period, index, schedule, onScheduleChange }: PeriodRowProps) {
  const startYear = getPeriodStartYear(schedule, index);
  const stocksPct = Math.round(period.targetStocksWeight * 100);
  const nextPeriod = schedule[index + 1];
  const periodNumber = index + 1;
  const { maxEndYear, stocksColClass } = resolvePeriodLayout(nextPeriod);

  return (
    <div
      data-testid={`allocation-period-${periodNumber}`}
      className="grid grid-cols-1 items-end gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
    >
      <div className="sm:col-span-4">
        <p className="text-sm font-medium text-slate-800">Period {periodNumber}</p>
        <PeriodSpanLabel startYear={startYear} endYear={period.endYear} hasNext={Boolean(nextPeriod)} />
      </div>

      <PeriodEndYearField
        periodNumber={periodNumber}
        startYear={startYear}
        endYear={period.endYear}
        maxEndYear={maxEndYear}
        onChange={(nextEndYear) =>
          onScheduleChange(updatePeriodEndYear(schedule, index, nextEndYear))
        }
      />

      <div className={stocksColClass}>
        <NumberField
          id={`period-${periodNumber}-stocks-pct`}
          label={`Period ${periodNumber} Target Allocation (Stocks %)`}
          value={stocksPct}
          min={SCENARIO_BOUNDS.stocksPct.min}
          max={SCENARIO_BOUNDS.stocksPct.max}
          step={5}
          hint={`Bonds: ${100 - stocksPct}%`}
          onChange={(nextStocksPct) =>
            onScheduleChange(updatePeriodStocksWeight(schedule, index, nextStocksPct / 100))
          }
        />
      </div>

      <DeletePeriodButton
        visible={schedule.length > 1}
        periodNumber={periodNumber}
        onDelete={() => onScheduleChange(deleteAllocationPeriod(schedule, index))}
      />
    </div>
  );
}

export function AllocationScheduleEditor({
  schedule,
  rebalanceSchedule,
  rebalanceOnPeriodChange,
  onScheduleChange,
  onRebalanceOnPeriodChange,
}: AllocationScheduleEditorProps) {
  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Allocation Schedule
          </h4>
          <ScheduleSummaryLine schedule={schedule} />
        </div>
        <button
          type="button"
          disabled={!canAddAllocationPeriod(schedule)}
          onClick={() => onScheduleChange(addAllocationPeriod(schedule))}
          className="rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
        >
          + Add Allocation Period
        </button>
      </div>

      <div className="space-y-2">
        {schedule.map((period, index) => (
          <PeriodRow
            key={index}
            period={period}
            index={index}
            schedule={schedule}
            onScheduleChange={onScheduleChange}
          />
        ))}
      </div>

      <BoundaryRebalanceControl
        visible={schedule.length > 1}
        isScheduledRebalance={rebalanceSchedule !== 'buy-and-hold'}
        rebalanceOnPeriodChange={rebalanceOnPeriodChange}
        onChange={onRebalanceOnPeriodChange}
      />
    </div>
  );
}
