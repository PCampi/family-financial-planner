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
import { getMinHorizonYears, resizeScheduleHorizon } from '../domain/schedule';
import type {
  BondsTaxProfile,
  InflationModel,
  RebalanceSchedule,
  ReturnModel,
  SimulationAnalytics,
  SimulationResult,
  YearlyPercentilePoint,
} from '../domain/types';
import { AllocationChart } from './AllocationChart';
import { AllocationScheduleEditor } from './AllocationScheduleEditor';
import {
  formatAxisEur,
  formatEur,
  formatHeaderSchedulePrefix,
  formatInteger,
  formatPercent,
  formatPortfolioVariance,
  formatPrimaryMetrics,
  formatRecoveryYears,
  formatTerminalWealthVariance,
} from './format';
import { NumberField } from './NumberField';
import {
  DEFAULT_TRACER_SCENARIO,
  SCENARIO_BOUNDS,
  parseScenarioFromSearch,
  serializeScenarioToSearch,
  type TracerScenario,
} from './scenarioUrl';
import { useSimulation, type SimulationStatus } from './useSimulation';

const REBALANCE_LABELS: Readonly<Record<RebalanceSchedule, string>> = {
  'buy-and-hold': 'Buy-and-Hold',
  annual: 'Annual Rebalancing',
  monthly: 'Monthly Rebalancing',
};

const RETURN_MODEL_LABELS: Readonly<Record<ReturnModel, string>> = {
  gbm: 'Log-Normal (GBM)',
  'student-t-mild': 'Fat-Tailed (Student-t) — Mild (ν = 10)',
  'student-t-moderate': 'Fat-Tailed (Student-t) — Moderate (ν = 5)',
  'student-t-severe': 'Fat-Tailed (Student-t) — Severe (ν = 3)',
};

const BONDS_TAX_SUMMARY: Readonly<Record<BondsTaxProfile, string>> = {
  government: 'Gov Bonds 12.5%',
  corporate: 'Corp Bonds 26%',
};

interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

const REBALANCE_OPTIONS: readonly SelectOption<RebalanceSchedule>[] = [
  { value: 'buy-and-hold', label: 'Buy-and-Hold' },
  { value: 'annual', label: 'Annual' },
  { value: 'monthly', label: 'Monthly' },
];

const RETURN_MODEL_OPTIONS: readonly SelectOption<ReturnModel>[] = [
  { value: 'gbm', label: RETURN_MODEL_LABELS.gbm },
  { value: 'student-t-mild', label: RETURN_MODEL_LABELS['student-t-mild'] },
  { value: 'student-t-moderate', label: RETURN_MODEL_LABELS['student-t-moderate'] },
  { value: 'student-t-severe', label: RETURN_MODEL_LABELS['student-t-severe'] },
];

const INFLATION_MODEL_OPTIONS: readonly SelectOption<InflationModel>[] = [
  { value: 'constant', label: 'Constant Inflation' },
  { value: 'stochastic-t', label: 'Stochastic Fat-Tailed Inflation' },
];

const BONDS_TAX_OPTIONS: readonly SelectOption<BondsTaxProfile>[] = [
  { value: 'government', label: 'Government Bonds (12.5%)' },
  { value: 'corporate', label: 'Corporate Bonds (26%)' },
];

function describeInflationModel(scenario: TracerScenario): string {
  if (scenario.inflationModel === 'stochastic-t') {
    return `Stochastic Fat-Tailed Inflation (${scenario.inflationRatePct}%, σ = ${scenario.inflationVolatilityPct}%)`;
  }
  return `Constant Inflation (${scenario.inflationRatePct}%)`;
}

function describeContributionStrategy(scenario: TracerScenario): string {
  if (scenario.lumpSumEur > 0 && scenario.monthlyContributionEur > 0) {
    return 'Lump Sum + Dollar-Cost Averaging';
  }
  if (scenario.monthlyContributionEur > 0) {
    return 'Dollar-Cost Averaging';
  }
  return 'Lump Sum';
}

interface ControlGroupProps {
  readonly scenario: TracerScenario;
  readonly onUpdate: (patch: Partial<TracerScenario>) => void;
}

function PortfolioControls({ scenario, onUpdate }: ControlGroupProps) {
  const minHorizonYears = getMinHorizonYears(scenario.allocationSchedule);
  const horizonHint =
    scenario.allocationSchedule.length > 1
      ? `Min: ${minHorizonYears} yrs (final period starts Y${minHorizonYears})`
      : undefined;

  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Portfolio &amp; Contributions
      </legend>
      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          id="lump-sum"
          label="Initial Lump Sum (EUR)"
          value={scenario.lumpSumEur}
          min={SCENARIO_BOUNDS.lumpSumEur.min}
          max={SCENARIO_BOUNDS.lumpSumEur.max}
          step={10000}
          onChange={(lumpSumEur) => onUpdate({ lumpSumEur })}
        />

        <NumberField
          id="monthly-contribution"
          label="Monthly Contribution (EUR)"
          value={scenario.monthlyContributionEur}
          min={SCENARIO_BOUNDS.monthlyContributionEur.min}
          max={SCENARIO_BOUNDS.monthlyContributionEur.max}
          step={100}
          onChange={(monthlyContributionEur) => onUpdate({ monthlyContributionEur })}
        />

        <NumberField
          id="horizon-years"
          label="Time Horizon (Years)"
          value={scenario.horizonYears}
          min={minHorizonYears}
          max={SCENARIO_BOUNDS.horizonYears.max}
          step={1}
          hint={horizonHint}
          onChange={(horizonYears) => {
            const nextSchedule = resizeScheduleHorizon(scenario.allocationSchedule, horizonYears);
            const nextHorizon = nextSchedule[nextSchedule.length - 1]!.endYear;
            onUpdate({ horizonYears: nextHorizon, allocationSchedule: nextSchedule });
          }}
        />

        <SelectField
          id="rebalance-schedule"
          label="Rebalancing"
          value={scenario.rebalanceSchedule}
          options={REBALANCE_OPTIONS}
          onChange={(rebalanceSchedule) => onUpdate({ rebalanceSchedule })}
        />

        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
          <input
            id="index-inflation"
            type="checkbox"
            checked={scenario.indexContributionsToInflation}
            onChange={(event) =>
              onUpdate({ indexContributionsToInflation: event.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <label htmlFor="index-inflation" className="text-sm text-slate-700">
            Index Contributions to Inflation
          </label>
        </div>
      </div>

      <AllocationScheduleEditor
        schedule={scenario.allocationSchedule}
        rebalanceSchedule={scenario.rebalanceSchedule}
        rebalanceOnPeriodChange={scenario.rebalanceOnPeriodChange}
        onScheduleChange={(allocationSchedule) =>
          onUpdate({
            allocationSchedule,
            horizonYears: allocationSchedule[allocationSchedule.length - 1]!.endYear,
          })
        }
        onRebalanceOnPeriodChange={(rebalanceOnPeriodChange) =>
          onUpdate({ rebalanceOnPeriodChange })
        }
      />
    </fieldset>
  );
}

function MarketControls({ scenario, onUpdate }: ControlGroupProps) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Market &amp; Inflation Assumptions
      </legend>
      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NumberField
          id="stocks-return"
          label="Stocks Expected Return (%)"
          value={scenario.stocksReturnPct}
          min={SCENARIO_BOUNDS.stocksReturnPct.min}
          max={SCENARIO_BOUNDS.stocksReturnPct.max}
          step={0.5}
          decimals={1}
          onChange={(stocksReturnPct) => onUpdate({ stocksReturnPct })}
        />

        <NumberField
          id="stocks-volatility"
          label="Stocks Volatility (%)"
          value={scenario.stocksVolatilityPct}
          min={SCENARIO_BOUNDS.stocksVolatilityPct.min}
          max={SCENARIO_BOUNDS.stocksVolatilityPct.max}
          step={0.5}
          decimals={1}
          onChange={(stocksVolatilityPct) => onUpdate({ stocksVolatilityPct })}
        />

        <NumberField
          id="asset-correlation"
          label="Asset Correlation"
          value={scenario.assetCorrelation}
          min={SCENARIO_BOUNDS.assetCorrelation.min}
          max={SCENARIO_BOUNDS.assetCorrelation.max}
          step={0.05}
          decimals={2}
          onChange={(assetCorrelation) => onUpdate({ assetCorrelation })}
        />

        <NumberField
          id="bonds-return"
          label="Bonds Expected Return (%)"
          value={scenario.bondsReturnPct}
          min={SCENARIO_BOUNDS.bondsReturnPct.min}
          max={SCENARIO_BOUNDS.bondsReturnPct.max}
          step={0.5}
          decimals={1}
          onChange={(bondsReturnPct) => onUpdate({ bondsReturnPct })}
        />

        <NumberField
          id="bonds-volatility"
          label="Bonds Volatility (%)"
          value={scenario.bondsVolatilityPct}
          min={SCENARIO_BOUNDS.bondsVolatilityPct.min}
          max={SCENARIO_BOUNDS.bondsVolatilityPct.max}
          step={0.5}
          decimals={1}
          onChange={(bondsVolatilityPct) => onUpdate({ bondsVolatilityPct })}
        />

        <SelectField
          id="return-model"
          label="Return Model"
          value={scenario.returnModel}
          options={RETURN_MODEL_OPTIONS}
          onChange={(returnModel) => onUpdate({ returnModel })}
        />

        <NumberField
          id="inflation-rate"
          label="Inflation Rate (%)"
          value={scenario.inflationRatePct}
          min={SCENARIO_BOUNDS.inflationRatePct.min}
          max={SCENARIO_BOUNDS.inflationRatePct.max}
          step={0.5}
          decimals={1}
          onChange={(inflationRatePct) => onUpdate({ inflationRatePct })}
        />

        <SelectField
          id="inflation-model"
          label="Inflation Model"
          value={scenario.inflationModel}
          options={INFLATION_MODEL_OPTIONS}
          onChange={(inflationModel) => onUpdate({ inflationModel })}
        />

        <NumberField
          id="inflation-volatility"
          label="Inflation Volatility (%)"
          value={scenario.inflationVolatilityPct}
          min={SCENARIO_BOUNDS.inflationVolatilityPct.min}
          max={SCENARIO_BOUNDS.inflationVolatilityPct.max}
          step={0.5}
          decimals={1}
          disabled={scenario.inflationModel === 'constant'}
          onChange={(inflationVolatilityPct) => onUpdate({ inflationVolatilityPct })}
        />
      </div>
    </fieldset>
  );
}

interface TaxScaleControlsProps extends ControlGroupProps {
  readonly onReset: () => void;
}

function TaxScaleControls({ scenario, onUpdate, onReset }: TaxScaleControlsProps) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Italian Tax &amp; Simulation
      </legend>
      <div className="mt-2 grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
        <SelectField
          id="bonds-tax-regime"
          label="Bonds Tax Regime"
          value={scenario.bondsTaxProfile}
          options={BONDS_TAX_OPTIONS}
          hint="Stocks UCITS ETF: 26% (no loss offset)"
          onChange={(bondsTaxProfile) => onUpdate({ bondsTaxProfile })}
        />

        <NumberField
          id="simulation-paths"
          label="Simulation Paths"
          value={scenario.numPaths}
          min={SCENARIO_BOUNDS.numPaths.min}
          max={SCENARIO_BOUNDS.numPaths.max}
          step={1000}
          hint="5.000–25.000 Monte Carlo paths"
          onChange={(numPaths) => onUpdate({ numPaths })}
        />

        <div className="flex sm:justify-end">
          <button
            type="button"
            onClick={onReset}
            className="rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Reset Defaults
          </button>
        </div>
      </div>
    </fieldset>
  );
}

interface ScenarioControlsProps {
  readonly scenario: TracerScenario;
  readonly onUpdate: (patch: Partial<TracerScenario>) => void;
  readonly onReset: () => void;
}

function ScenarioControls({ scenario, onUpdate, onReset }: ScenarioControlsProps) {
  return (
    <section className="mb-6 space-y-4">
      <PortfolioControls scenario={scenario} onUpdate={onUpdate} />
      <MarketControls scenario={scenario} onUpdate={onUpdate} />
      <TaxScaleControls scenario={scenario} onUpdate={onUpdate} onReset={onReset} />
    </section>
  );
}

interface SelectFieldProps<T extends string> {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly hint?: string;
  readonly onChange: (nextValue: T) => void;
}

function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  hint,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}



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
        <header className="mb-6 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Family Finance Planner
            </h1>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_STYLES[status]}`}
            >
              {STATUS_BADGE_LABELS[status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {formatHeaderSchedulePrefix(scenario.allocationSchedule)}
            {describeContributionStrategy(scenario)} · {REBALANCE_LABELS[scenario.rebalanceSchedule]} · {RETURN_MODEL_LABELS[scenario.returnModel]} · {describeInflationModel(scenario)} · {BONDS_TAX_SUMMARY[scenario.bondsTaxProfile]} · {formatInteger(scenario.numPaths)} paths
          </p>
        </header>

        <ScenarioControls
          scenario={scenario}
          onUpdate={(patch) => setScenario((prev) => ({ ...prev, ...patch }))}
          onReset={() => setScenario(DEFAULT_TRACER_SCENARIO)}
        />

        <SimulationResults status={status} result={result} error={error} />
      </main>
    </div>
  );
}
