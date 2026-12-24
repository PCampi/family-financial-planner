import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  SimulationAnalytics,
  SimulationResult,
  YearlyPercentilePoint,
} from '../domain/types';
import { AllocationChart } from './AllocationChart';
import {
  formatAxisEur,
  formatEur,
  formatPercent,
  formatPortfolioVariance,
  formatPrimaryMetrics,
  formatRecoveryYears,
  formatTerminalWealthVariance,
} from './format';
import { ScenarioControls } from './ScenarioControls';
import { formatPlanHeaderSummary } from './scenarioSummary';
import {
  DEFAULT_TRACER_SCENARIO,
  parseScenarioFromSearch,
  serializeScenarioToSearch,
  type TracerScenario,
} from './scenarioUrl';
import { useSimulation, type SimulationStatus } from './useSimulation';



const STATUS_BADGE_STYLES: Readonly<Record<SimulationStatus, string>> = {
  running: 'bg-amber-50 text-amber-800 border-amber-200',
  ready: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  error: 'bg-red-50 text-red-800 border-red-200',
};

const STATUS_BADGE_LABELS: Readonly<Record<SimulationStatus, string>> = {
  running: 'Simulating…',
  ready: 'Ready',
  error: 'Error',
};

const METRIC_VALUE_CLASSES: Readonly<Record<'lg' | 'md', string>> = {
  lg: 'mt-1 text-2xl font-semibold text-slate-900',
  md: 'mt-1 text-lg font-semibold text-slate-900',
};

const RESULTS_OPACITY_CLASSES: Readonly<Record<SimulationStatus, string>> = {
  running: 'opacity-65 transition-opacity',
  ready: 'transition-opacity',
  error: 'transition-opacity',
};

const EMPTY_RESULT_VIEW = {
  yearlySeries: [],
  yearlyAllocation: [],
  analytics: null,
} as const;

interface MetricCardProps {
  readonly label: string;
  readonly value: string;
  readonly testId: string;
  readonly size?: 'lg' | 'md';
  readonly subtext?: ReactNode;
}

function MetricCard({ label, value, testId, size = 'md', subtext }: MetricCardProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p data-testid={testId} className={METRIC_VALUE_CLASSES[size]}>
        {value}
      </p>
      {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
    </div>
  );
}

interface PrimaryMetricsPanelProps {
  readonly result: SimulationResult | null;
}

function PrimaryMetricsPanel({ result }: PrimaryMetricsPanelProps) {
  const metrics = formatPrimaryMetrics(result);

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <MetricCard
        label="Terminal Median Real Wealth (Net Liquidatable)"
        value={metrics.realWealth}
        testId="terminal-real-median"
        size="lg"
        subtext={
          <>
            Nominal:{' '}
            <span data-testid="terminal-nominal-median" className="font-medium text-slate-700">
              {metrics.nominalWealth}
            </span>
          </>
        }
      />
      <MetricCard
        label="Max Drawdown (Real TWR Median)"
        value={metrics.maxDrawdown}
        testId="metric-max-drawdown"
        size="lg"
      />
      <MetricCard
        label="Time to Recovery — Median (All Paths)"
        value={metrics.recoveryMedian}
        testId="metric-recovery-median"
        size="lg"
        subtext={
          <>
            p90:{' '}
            <span data-testid="metric-recovery-p90" className="font-medium text-slate-700">
              {metrics.recoveryP90}
            </span>
            {' · '}
            p95:{' '}
            <span data-testid="metric-recovery-p95" className="font-medium text-slate-700">
              {metrics.recoveryP95}
            </span>
          </>
        }
      />
      <MetricCard
        label="% Unrecovered Paths"
        value={metrics.unrecoveredPct}
        testId="metric-unrecovered-pct"
        size="lg"
      />
    </div>
  );
}

interface AnalyticsPanelProps {
  readonly analytics: SimulationAnalytics | null;
}

interface AnalyticsItem {
  readonly label: string;
  readonly testId: string;
  readonly format: (analytics: SimulationAnalytics) => string;
}

const SECONDARY_ANALYTICS_ITEMS: readonly AnalyticsItem[] = [
  { label: 'Real IRR (Median)', testId: 'metric-real-irr', format: (a) => formatPercent(a.realIrrMedian) },
  {
    label: 'Real Time-Weighted CAGR (TWR)',
    testId: 'metric-real-twr',
    format: (a) => formatPercent(a.realTwrCagrMedian),
  },
  {
    label: 'Nominal Time-Weighted CAGR (TWR)',
    testId: 'metric-nominal-twr',
    format: (a) => formatPercent(a.nominalTwrCagrMedian),
  },
  {
    label: 'Time to Recovery (Recovered Mean)',
    testId: 'metric-recovery-mean',
    format: (a) => formatRecoveryYears(a.timeToRecoveryConditionalMeanYears),
  },
  {
    label: 'Portfolio Variance (Annualised)',
    testId: 'metric-portfolio-variance',
    format: (a) => formatPortfolioVariance(a.portfolioVariance),
  },
  {
    label: 'Terminal Wealth Variance (Real)',
    testId: 'metric-terminal-variance',
    format: (a) => formatTerminalWealthVariance(a.terminalWealthVariance),
  },
];

function AnalyticsPanel({ analytics }: AnalyticsPanelProps) {
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {SECONDARY_ANALYTICS_ITEMS.map((item) => (
        <MetricCard
          key={item.testId}
          label={item.label}
          value={analytics ? item.format(analytics) : '—'}
          testId={item.testId}
        />
      ))}
    </div>
  );
}

interface WealthChartProps {
  readonly yearlySeries: readonly YearlyPercentilePoint[];
}

const HIDDEN_TOOLTIP_SERIES = new Set(['bandBase', 'outerLower', 'outerUpper']);

function formatTooltipEntry(value: unknown, name: unknown): [string | null, string | null] {
  const seriesName = String(name);
  if (HIDDEN_TOOLTIP_SERIES.has(seriesName)) {
    return [null, null];
  }
  return [formatEur(Number(value)), seriesName];
}

function WealthChart({ yearlySeries }: WealthChartProps) {
  const chartData = useMemo(
    () =>
      yearlySeries.map((point) => ({
        year: point.year,
        realP2_5: point.realP2_5,
        outerLower: Math.max(0, point.realP5 - point.realP2_5),
        innerBand: Math.max(0, point.realP95 - point.realP5),
        outerUpper: Math.max(0, point.realP97_5 - point.realP95),
        realP50: point.realP50,
      })),
    [yearlySeries],
  );

  return (
    <div
      data-testid="wealth-chart"
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-700">
          Real Wealth — Median (50th), 90% (5th–95th) &amp; 95% (2.5th–97.5th) Percentile Bands
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-blue-700" />
            Median
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-xs bg-blue-300/70" />
            90% Band
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-xs bg-blue-100" />
            95% Band
          </span>
        </div>
      </div>
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="year" tickFormatter={(year) => `Y${year}`} />
            <YAxis tickFormatter={formatAxisEur} width={84} />
            <Tooltip formatter={formatTooltipEntry} />
            <Area
              type="monotone"
              dataKey="realP2_5"
              stackId="percentileBand"
              name="bandBase"
              stroke="none"
              fill="transparent"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="outerLower"
              stackId="percentileBand"
              name="outerLower"
              stroke="none"
              fill="#dbeafe"
              fillOpacity={0.65}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="innerBand"
              stackId="percentileBand"
              name="90% Percentile Band Width"
              stroke="none"
              fill="#93c5fd"
              fillOpacity={0.55}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="outerUpper"
              stackId="percentileBand"
              name="outerUpper"
              stroke="none"
              fill="#dbeafe"
              fillOpacity={0.65}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="realP50"
              name="Real Wealth (Median)"
              stroke="#1d4ed8"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface SimulationResultsProps {
  readonly status: SimulationStatus;
  readonly result: SimulationResult | null;
  readonly error: string | null;
}

function ErrorAlert({ error }: { readonly error: string | null }) {
  if (!error) {
    return null;
  }
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
      {error}
    </p>
  );
}

function SimulationResults({ status, result, error }: SimulationResultsProps) {
  const view = result ?? EMPTY_RESULT_VIEW;

  return (
    <section data-sim-state={status} aria-live="polite" className={RESULTS_OPACITY_CLASSES[status]}>
      <ErrorAlert error={error} />

      <div className="mb-6 space-y-6">
        <WealthChart yearlySeries={view.yearlySeries} />
        <AllocationChart yearlyAllocation={view.yearlyAllocation} />
      </div>

      <PrimaryMetricsPanel result={result} />

      <AnalyticsPanel analytics={view.analytics} />
    </section>
  );
}

export interface PageHeaderProps {
  readonly scenario: TracerScenario;
  readonly status: SimulationStatus;
  readonly onReset: () => void;
}

export function PageHeader({ scenario, status, onReset }: PageHeaderProps) {
  return (
    <header className="mb-6 border-b border-slate-200 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Family Finance Planner
        </h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Reset Defaults
          </button>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_STYLES[status]}`}
          >
            {STATUS_BADGE_LABELS[status]}
          </span>
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-600">{formatPlanHeaderSummary(scenario)}</p>
    </header>
  );
}

export function App() {
  const [scenario, setScenario] = useState<TracerScenario>(() =>
    parseScenarioFromSearch(window.location.search),
  );

  useEffect(() => {
    const nextSearch = serializeScenarioToSearch(scenario);
    if (window.location.search !== nextSearch) {
      window.history.replaceState(null, '', nextSearch);
    }
  }, [scenario]);

  const { status, result, error } = useSimulation(scenario);

  return (
    <div className="min-h-screen bg-slate-50/70">
      <main className="mx-auto max-w-6xl p-6 font-sans text-slate-900">
        <PageHeader
          scenario={scenario}
          status={status}
          onReset={() => setScenario(DEFAULT_TRACER_SCENARIO)}
        />

        <ScenarioControls
          scenario={scenario}
          onUpdate={(patch) => setScenario((prev) => ({ ...prev, ...patch }))}
        />

        <SimulationResults status={status} result={result} error={error} />
      </main>
    </div>
  );
}
