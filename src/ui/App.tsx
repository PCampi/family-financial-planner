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
import type { YearlyPercentilePoint } from '../domain/types';
import { formatAxisEur, formatEur } from './format';
import {
  SCENARIO_BOUNDS,
  parseScenarioFromSearch,
  serializeScenarioToSearch,
  type TracerScenario,
} from './scenarioUrl';
import { useSimulation } from './useSimulation';

function parseBoundedInput(raw: string, min: number, max: number): number | null {
  if (raw.trim() === '') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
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

interface NumberFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly hint?: string;
  readonly onChange: (nextValue: number) => void;
}

function NumberField({ id, label, value, min, max, step, hint, onChange }: NumberFieldProps) {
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
        onChange={(event) => {
          const next = parseBoundedInput(event.target.value, min, max);
          if (next !== null) {
            onChange(next);
          }
        }}
        className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
      />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

interface WealthChartProps {
  readonly yearlySeries: readonly YearlyPercentilePoint[];
}

function formatTooltipEntry(value: unknown, name: unknown): [string | null, string | null] {
  if (name === 'bandBase') {
    return [null, null];
  }
  return [formatEur(Number(value)), String(name)];
}

function WealthChart({ yearlySeries }: WealthChartProps) {
  const chartData = useMemo(
    () =>
      yearlySeries.map((point) => ({
        year: point.year,
        realP5: point.realP5,
        bandWidth: Math.max(0, point.realP95 - point.realP5),
        realP50: point.realP50,
      })),
    [yearlySeries],
  );

  return (
    <div className="rounded border border-slate-200 p-4">
      <h2 className="mb-3 text-sm font-medium text-slate-700">
        Real Wealth — Median (50th) &amp; 90% Percentile Band (5th–95th)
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
              dataKey="realP5"
              stackId="percentileBand"
              name="bandBase"
              stroke="none"
              fill="transparent"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="bandWidth"
              stackId="percentileBand"
              name="90% Percentile Band Width"
              stroke="none"
              fill="#93c5fd"
              fillOpacity={0.45}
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
    <main className="mx-auto max-w-4xl p-6 font-sans text-slate-900">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold">Family Finance Planner</h1>
        <p className="text-sm text-slate-600">
          {describeContributionStrategy(scenario)} · Buy-and-Hold · Log-Normal (GBM) · Constant Inflation (2%) · 500 paths
        </p>
      </header>

      <section className="mb-6 grid grid-cols-1 gap-4 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          id="stocks-pct"
          label="Target Allocation (Stocks %)"
          value={scenario.stocksPct}
          min={SCENARIO_BOUNDS.stocksPct.min}
          max={SCENARIO_BOUNDS.stocksPct.max}
          step={5}
          hint={`Bonds: ${100 - scenario.stocksPct}%`}
          onChange={(stocksPct) => setScenario((prev) => ({ ...prev, stocksPct }))}
        />

        <NumberField
          id="lump-sum"
          label="Initial Lump Sum (EUR)"
          value={scenario.lumpSumEur}
          min={SCENARIO_BOUNDS.lumpSumEur.min}
          max={SCENARIO_BOUNDS.lumpSumEur.max}
          step={10000}
          onChange={(lumpSumEur) => setScenario((prev) => ({ ...prev, lumpSumEur }))}
        />

        <NumberField
          id="monthly-contribution"
          label="Monthly Contribution (EUR)"
          value={scenario.monthlyContributionEur}
          min={SCENARIO_BOUNDS.monthlyContributionEur.min}
          max={SCENARIO_BOUNDS.monthlyContributionEur.max}
          step={100}
          onChange={(monthlyContributionEur) =>
            setScenario((prev) => ({ ...prev, monthlyContributionEur }))
          }
        />

        <NumberField
          id="horizon-years"
          label="Time Horizon (Years)"
          value={scenario.horizonYears}
          min={SCENARIO_BOUNDS.horizonYears.min}
          max={SCENARIO_BOUNDS.horizonYears.max}
          step={1}
          onChange={(horizonYears) => setScenario((prev) => ({ ...prev, horizonYears }))}
        />

        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
          <input
            id="index-inflation"
            type="checkbox"
            checked={scenario.indexContributionsToInflation}
            onChange={(event) =>
              setScenario((prev) => ({
                ...prev,
                indexContributionsToInflation: event.target.checked,
              }))
            }
            className="h-4 w-4 rounded border-slate-300"
          />
          <label htmlFor="index-inflation" className="text-sm text-slate-700">
            Index Contributions to Inflation
          </label>
        </div>
      </section>

      <section data-sim-state={status} aria-live="polite">
        {error && (
          <p role="alert" className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded border border-slate-200 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Terminal Median Real Wealth (Net Liquidatable)
            </p>
            <p
              data-testid="terminal-real-median"
              className="mt-1 text-2xl font-semibold text-slate-900"
            >
              {result ? formatEur(result.terminalRealMedian) : '—'}
            </p>
          </div>

          <div className="rounded border border-slate-200 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Terminal Median Nominal Wealth (Net Liquidatable)
            </p>
            <p
              data-testid="terminal-nominal-median"
              className="mt-1 text-2xl font-semibold text-slate-900"
            >
              {result ? formatEur(result.terminalNominalMedian) : '—'}
            </p>
          </div>
        </div>

        <WealthChart yearlySeries={result?.yearlySeries ?? []} />
      </section>
    </main>
  );
}
