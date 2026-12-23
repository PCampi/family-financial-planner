import { getPeriodStartYear } from '../domain/schedule';
import type { AllocationPeriod, RecoverySummary } from '../domain/types';

const EUR_LOCALE = 'it-IT';

const eurFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const compactEurFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const percentTwoDecimalFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentOneDecimalFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'percent',
  maximumFractionDigits: 1,
});

const decimalOneFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  maximumFractionDigits: 1,
});

const decimalFourFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const compactNumberFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  notation: 'compact',
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  maximumFractionDigits: 0,
  useGrouping: true,
});

export function formatEur(value: number): string {
  return eurFormatter.format(value);
}

export function formatAxisEur(value: number): string {
  return compactEurFormatter.format(value);
}

export function formatPercent(rate: number): string {
  return percentTwoDecimalFormatter.format(rate);
}

export function formatSharePct(pct: number): string {
  return percentOneDecimalFormatter.format(pct / 100);
}

export function formatRecoveryYears(years: number | null): string {
  if (years === null) {
    return '—';
  }
  if (!Number.isFinite(years)) {
    return 'Unrecovered';
  }
  return `${decimalOneFormatter.format(years)} yr`;
}

export function formatPortfolioVariance(variance: number): string {
  return decimalFourFormatter.format(variance);
}

export function formatTerminalWealthVariance(varianceEurSq: number): string {
  return `${compactNumberFormatter.format(varianceEurSq)} €²`;
}

export function formatInteger(value: number): string {
  return integerFormatter.format(value);
}

export function formatAllocationScheduleSummary(schedule: readonly AllocationPeriod[]): string {
  return schedule
    .map((period, index) => {
      const startYear = getPeriodStartYear(schedule, index);
      const stocksPct = Math.round(period.targetStocksWeight * 100);
      return `${stocksPct}/${100 - stocksPct} (Y${startYear}–${period.endYear})`;
    })
    .join(' → ');
}

export function formatHeaderSchedulePrefix(schedule: readonly AllocationPeriod[]): string {
  return schedule.length > 1 ? `${formatAllocationScheduleSummary(schedule)} · ` : '';
}

export function formatAllocationTooltip(
  value: number | string | readonly (number | string)[] | undefined,
  name: string | number | undefined,
): [string, string] | null {
  if (typeof value !== 'number') {
    return null;
  }
  return [formatSharePct(value), String(name ?? '')];
}

export interface PrimaryMetricsSource {
  readonly terminalRealMedian: number;
  readonly terminalNominalMedian: number;
  readonly analytics: Omit<RecoverySummary, 'timeToRecoveryConditionalMeanYears'>;
}

export interface FormattedPrimaryMetrics {
  readonly realWealth: string;
  readonly nominalWealth: string;
  readonly maxDrawdown: string;
  readonly recoveryMedian: string;
  readonly recoveryP90: string;
  readonly recoveryP95: string;
  readonly unrecoveredPct: string;
}

const EMPTY_PRIMARY_METRICS: FormattedPrimaryMetrics = {
  realWealth: '—',
  nominalWealth: '—',
  maxDrawdown: '—',
  recoveryMedian: '—',
  recoveryP90: '—',
  recoveryP95: '—',
  unrecoveredPct: '—',
};

export function formatPrimaryMetrics(source: PrimaryMetricsSource | null): FormattedPrimaryMetrics {
  if (source === null) {
    return EMPTY_PRIMARY_METRICS;
  }
  const { analytics } = source;
  return {
    realWealth: formatEur(source.terminalRealMedian),
    nominalWealth: formatEur(source.terminalNominalMedian),
    maxDrawdown: formatPercent(analytics.maxDrawdownMedian),
    recoveryMedian: formatRecoveryYears(analytics.timeToRecoveryMedianYears),
    recoveryP90: formatRecoveryYears(analytics.timeToRecoveryP90Years),
    recoveryP95: formatRecoveryYears(analytics.timeToRecoveryP95Years),
    unrecoveredPct: formatSharePct(analytics.unrecoveredPathsPct),
  };
}
