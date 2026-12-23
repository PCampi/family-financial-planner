import { useEffect, useMemo, useState } from 'react';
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
  InflationModel,
  RebalanceSchedule,
  ReturnModel,
  SimulationAnalytics,
  YearlyPercentilePoint,
} from '../domain/types';
import {
  formatAxisEur,
  formatEur,
  formatPercent,
  formatPortfolioVariance,
  formatRecoveryYears,
  formatSharePct,
  formatTerminalWealthVariance,
} from './format';
import {
  SCENARIO_BOUNDS,
  parseScenarioFromSearch,
  serializeScenarioToSearch,
  type TracerScenario,
} from './scenarioUrl';
import { useSimulation } from './useSimulation';

function parseBoundedInput(
  raw: string,
  min: number,
  max: number,
  decimals = 0,
): number | null {
  if (raw.trim() === '') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const factor = 10 ** decimals;
  const rounded = Math.round(parsed * factor) / factor;
  return Math.min(max, Math.max(min, rounded));
}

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

function describeInflationModel(scenario: TracerScenario): string {
  if (scenario.inflationModel === 'stochastic-t') {
    return `Stochastic Fat-Tailed Inflation (2%, σ = ${scenario.inflationVolatilityPct}%)`;
  }
  return 'Constant Inflation (2%)';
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

interface ScenarioControlsProps {
  readonly scenario: TracerScenario;
  readonly onUpdate: (patch: Partial<TracerScenario>) => void;
}

function ScenarioControls({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <section className="mb-6 grid grid-cols-1 gap-4 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <NumberField
        id="stocks-pct"
        label="Target Allocation (Stocks %)"
        value={scenario.stocksPct}
        min={SCENARIO_BOUNDS.stocksPct.min}
        max={SCENARIO_BOUNDS.stocksPct.max}
        step={5}
        hint={`Bonds: ${100 - scenario.stocksPct}%`}
        onChange={(stocksPct) => onUpdate({ stocksPct })}
      />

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
        min={SCENARIO_BOUNDS.horizonYears.min}
        max={SCENARIO_BOUNDS.horizonYears.max}
        step={1}
        onChange={(horizonYears) => onUpdate({ horizonYears })}
      />

      <SelectField
        id="rebalance-schedule"
        label="Rebalancing"
        value={scenario.rebalanceSchedule}
        options={REBALANCE_OPTIONS}
        onChange={(rebalanceSchedule) => onUpdate({ rebalanceSchedule })}
      />

      <SelectField
        id="return-model"
        label="Return Model"
        value={scenario.returnModel}
        options={RETURN_MODEL_OPTIONS}
        onChange={(returnModel) => onUpdate({ returnModel })}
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

      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
        <input
          id="index-inflation"
          type="checkbox"
          checked={scenario.indexContributionsToInflation}
          onChange={(event) =>
            onUpdate({ indexContributionsToInflation: event.target.checked })
          }
          className="h-4 w-4 rounded border-slate-300"
        />
        <label htmlFor="index-inflation" className="text-sm text-slate-700">
          Index Contributions to Inflation
        </label>
      </div>
    </section>
  );
}

interface SelectFieldProps<T extends string> {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (nextValue: T) => void;
}

function SelectField<T extends string>({
  id,
  label,
  value,
  options,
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
    </div>
  );
}

interface NumberFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals?: number;
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly onChange: (nextValue: number) => void;
}

function NumberField({
  id,
  label,
  value,
  min,
  max,
  step,
  decimals = 0,
  disabled = false,
  hint,
  onChange,
}: NumberFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const next = parseBoundedInput(event.target.value, min, max, decimals);
          if (next !== null) {
            onChange(next);
          }
        }}
        className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-400"
      />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

interface MetricCardProps {
  readonly label: string;
  readonly value: string;
  readonly testId: string;
  readonly size?: 'lg' | 'md';
}

function MetricCard({ label, value, testId, size = 'md' }: MetricCardProps) {
  const valueClass =
    size === 'lg'
      ? 'mt-1 text-2xl font-semibold text-slate-900'
      : 'mt-1 text-lg font-semibold text-slate-900';

  return (
    <div className="rounded border border-slate-200 p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p data-testid={testId} className={valueClass}>
        {value}
      </p>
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

const ANALYTICS_ITEMS: readonly AnalyticsItem[] = [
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
    label: 'Max Drawdown (Real TWR Median)',
    testId: 'metric-max-drawdown',
    format: (a) => formatPercent(a.maxDrawdownMedian),
  },
  {
    label: 'Time to Recovery (Censored Median)',
    testId: 'metric-recovery-median',
    format: (a) => formatRecoveryYears(a.timeToRecoveryMedianYears),
  },
  {
    label: 'Time to Recovery (Recovered Mean)',
    testId: 'metric-recovery-mean',
    format: (a) => formatRecoveryYears(a.timeToRecoveryConditionalMeanYears),
  },
  {
    label: '% Unrecovered Paths',
    testId: 'metric-unrecovered-pct',
    format: (a) => formatSharePct(a.unrecoveredPathsPct),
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
      {ANALYTICS_ITEMS.map((item) => (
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
    <div className="rounded border border-slate-200 p-4">
      <h2 className="mb-3 text-sm font-medium text-slate-700">
        Real Wealth — Median (50th), 90% (5th–95th) &amp; 95% (2.5th–97.5th) Percentile Bands
      </h2>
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
    <main className="mx-auto max-w-5xl p-6 font-sans text-slate-900">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold">Family Finance Planner</h1>
        <p className="text-sm text-slate-600">
          {describeContributionStrategy(scenario)} · {REBALANCE_LABELS[scenario.rebalanceSchedule]} · {RETURN_MODEL_LABELS[scenario.returnModel]} · {describeInflationModel(scenario)} · 500 paths
        </p>
      </header>

      <ScenarioControls
        scenario={scenario}
        onUpdate={(patch) => setScenario((prev) => ({ ...prev, ...patch }))}
      />

      <section data-sim-state={status} aria-live="polite">
        {error && (
          <p role="alert" className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricCard
            label="Terminal Median Real Wealth (Net Liquidatable)"
            value={result ? formatEur(result.terminalRealMedian) : '—'}
            testId="terminal-real-median"
            size="lg"
          />
          <MetricCard
            label="Terminal Median Nominal Wealth (Net Liquidatable)"
            value={result ? formatEur(result.terminalNominalMedian) : '—'}
            testId="terminal-nominal-median"
            size="lg"
          />
        </div>

        <AnalyticsPanel analytics={result?.analytics ?? null} />

        <WealthChart yearlySeries={result?.yearlySeries ?? []} />
      </section>
    </main>
  );
}
