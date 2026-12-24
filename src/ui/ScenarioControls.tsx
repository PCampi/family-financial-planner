import { useState } from 'react';
import { getMinHorizonYears, resizeScheduleHorizon } from '../domain/schedule';
import type {
  BondsTaxProfile,
  InflationModel,
  RebalanceSchedule,
  ReturnModel,
} from '../domain/types';
import { AllocationScheduleEditor } from './AllocationScheduleEditor';
import { CollapsibleCard } from './CollapsibleCard';
import { NumberField } from './NumberField';
import {
  RETURN_MODEL_LABELS,
  formatMarketAssumptionsSummary,
  formatSimulationEngineSummary,
  isMarketAssumptionsCustomized,
  isSimulationEngineCustomized,
} from './scenarioSummary';
import { SCENARIO_BOUNDS, type TracerScenario } from './scenarioUrl';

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

export interface ScenarioControlsProps {
  readonly scenario: TracerScenario;
  readonly onUpdate: (patch: Partial<TracerScenario>) => void;
}

interface CollapsibleScenarioCardProps extends ScenarioControlsProps {
  readonly isOpen: boolean;
  readonly onToggle: () => void;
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

function IndexContributionsControl({
  checked,
  disabled,
  onChange,
}: {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  const labelColor = disabled ? 'text-slate-400' : 'text-slate-700';

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          id="index-inflation"
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <label htmlFor="index-inflation" className={`text-sm ${labelColor}`}>
          Index Contributions to Inflation
        </label>
      </div>
      {disabled && (
        <p className="text-xs text-slate-500">Applies to recurring monthly deposits</p>
      )}
    </div>
  );
}

function ContributionsSubSection({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <div className="mt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Contributions
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NumberField
          id="lump-sum"
          label="Initial Lump Sum (EUR)"
          value={scenario.lumpSumEur}
          min={SCENARIO_BOUNDS.lumpSumEur.min}
          max={SCENARIO_BOUNDS.lumpSumEur.max}
          step={10000}
          onChange={(lumpSumEur) => onUpdate({ lumpSumEur })}
        />

        <div className="space-y-2.5">
          <NumberField
            id="monthly-contribution"
            label="Monthly Contribution (EUR)"
            value={scenario.monthlyContributionEur}
            min={SCENARIO_BOUNDS.monthlyContributionEur.min}
            max={SCENARIO_BOUNDS.monthlyContributionEur.max}
            step={100}
            onChange={(monthlyContributionEur) => onUpdate({ monthlyContributionEur })}
          />
          <IndexContributionsControl
            checked={scenario.indexContributionsToInflation}
            disabled={scenario.monthlyContributionEur === 0}
            onChange={(indexContributionsToInflation) =>
              onUpdate({ indexContributionsToInflation })
            }
          />
        </div>
      </div>
    </div>
  );
}

function AllocationRebalancingTaxSubSection({ scenario, onUpdate }: ScenarioControlsProps) {
  const minHorizonYears = getMinHorizonYears(scenario.allocationSchedule);
  const horizonHint =
    scenario.allocationSchedule.length > 1
      ? `Min: ${minHorizonYears} yrs (final period starts Y${minHorizonYears})`
      : undefined;

  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Allocation, Rebalancing &amp; Tax
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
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

        <SelectField
          id="bonds-tax-regime"
          label="Bonds Tax Regime"
          value={scenario.bondsTaxProfile}
          options={BONDS_TAX_OPTIONS}
          hint="Stocks UCITS ETF: 26% (no loss offset)"
          onChange={(bondsTaxProfile) => onUpdate({ bondsTaxProfile })}
        />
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
    </div>
  );
}

export function YourPlanCard({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <section
      data-testid="your-plan-card"
      className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
    >
      <h2 className="text-base font-semibold tracking-tight text-slate-900">Your Plan</h2>
      <ContributionsSubSection scenario={scenario} onUpdate={onUpdate} />
      <AllocationRebalancingTaxSubSection scenario={scenario} onUpdate={onUpdate} />
    </section>
  );
}

interface AssetClassPairProps {
  readonly title: string;
  readonly returnId: string;
  readonly returnLabel: string;
  readonly returnValue: number;
  readonly returnBounds: { readonly min: number; readonly max: number };
  readonly onReturnChange: (value: number) => void;
  readonly volatilityId: string;
  readonly volatilityLabel: string;
  readonly volatilityValue: number;
  readonly volatilityBounds: { readonly min: number; readonly max: number };
  readonly onVolatilityChange: (value: number) => void;
}

function AssetClassPair({
  title,
  returnId,
  returnLabel,
  returnValue,
  returnBounds,
  onReturnChange,
  volatilityId,
  volatilityLabel,
  volatilityValue,
  volatilityBounds,
  onVolatilityChange,
}: AssetClassPairProps) {
  return (
    <div className="rounded-md border border-slate-200/80 bg-slate-50/50 p-3">
      <h4 className="mb-2.5 text-xs font-semibold text-slate-700">{title}</h4>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        <NumberField
          id={returnId}
          label={returnLabel}
          value={returnValue}
          min={returnBounds.min}
          max={returnBounds.max}
          step={0.5}
          decimals={1}
          onChange={onReturnChange}
        />
        <NumberField
          id={volatilityId}
          label={volatilityLabel}
          value={volatilityValue}
          min={volatilityBounds.min}
          max={volatilityBounds.max}
          step={0.5}
          decimals={1}
          onChange={onVolatilityChange}
        />
      </div>
    </div>
  );
}

function AssetClassesGroup({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Asset Classes
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
        <AssetClassPair
          title="Stocks"
          returnId="stocks-return"
          returnLabel="Stocks Expected Return (%)"
          returnValue={scenario.stocksReturnPct}
          returnBounds={SCENARIO_BOUNDS.stocksReturnPct}
          onReturnChange={(stocksReturnPct) => onUpdate({ stocksReturnPct })}
          volatilityId="stocks-volatility"
          volatilityLabel="Stocks Volatility (%)"
          volatilityValue={scenario.stocksVolatilityPct}
          volatilityBounds={SCENARIO_BOUNDS.stocksVolatilityPct}
          onVolatilityChange={(stocksVolatilityPct) => onUpdate({ stocksVolatilityPct })}
        />

        <AssetClassPair
          title="Bonds"
          returnId="bonds-return"
          returnLabel="Bonds Expected Return (%)"
          returnValue={scenario.bondsReturnPct}
          returnBounds={SCENARIO_BOUNDS.bondsReturnPct}
          onReturnChange={(bondsReturnPct) => onUpdate({ bondsReturnPct })}
          volatilityId="bonds-volatility"
          volatilityLabel="Bonds Volatility (%)"
          volatilityValue={scenario.bondsVolatilityPct}
          volatilityBounds={SCENARIO_BOUNDS.bondsVolatilityPct}
          onVolatilityChange={(bondsVolatilityPct) => onUpdate({ bondsVolatilityPct })}
        />
      </div>
    </div>
  );
}

function ReturnDynamicsGroup({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <div className="border-t border-slate-100 pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Return Dynamics
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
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

        <SelectField
          id="return-model"
          label="Return Model"
          value={scenario.returnModel}
          options={RETURN_MODEL_OPTIONS}
          onChange={(returnModel) => onUpdate({ returnModel })}
        />
      </div>
    </div>
  );
}

function InflationGroup({ scenario, onUpdate }: ScenarioControlsProps) {
  return (
    <div className="border-t border-slate-100 pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Inflation</h3>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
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
    </div>
  );
}

export function MarketAssumptionsCard({
  scenario,
  onUpdate,
  isOpen,
  onToggle,
}: CollapsibleScenarioCardProps) {
  return (
    <CollapsibleCard
      id="market-assumptions"
      testId="market-assumptions-card"
      title="Market & Inflation Assumptions"
      summary={formatMarketAssumptionsSummary(scenario)}
      customized={isMarketAssumptionsCustomized(scenario)}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      <div className="space-y-4">
        <AssetClassesGroup scenario={scenario} onUpdate={onUpdate} />
        <ReturnDynamicsGroup scenario={scenario} onUpdate={onUpdate} />
        <InflationGroup scenario={scenario} onUpdate={onUpdate} />
      </div>
    </CollapsibleCard>
  );
}

export function SimulationEngineCard({
  scenario,
  onUpdate,
  isOpen,
  onToggle,
}: CollapsibleScenarioCardProps) {
  return (
    <CollapsibleCard
      id="simulation-engine"
      testId="simulation-engine-card"
      title="Simulation Engine"
      summary={formatSimulationEngineSummary(scenario)}
      customized={isSimulationEngineCustomized(scenario)}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      <div className="max-w-xs">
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
      </div>
    </CollapsibleCard>
  );
}

export function ScenarioControls({ scenario, onUpdate }: ScenarioControlsProps) {
  const [marketOpen, setMarketOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);

  return (
    <section className="mb-6 space-y-4">
      <YourPlanCard scenario={scenario} onUpdate={onUpdate} />
      <MarketAssumptionsCard
        scenario={scenario}
        onUpdate={onUpdate}
        isOpen={marketOpen}
        onToggle={() => setMarketOpen((open) => !open)}
      />
      <SimulationEngineCard
        scenario={scenario}
        onUpdate={onUpdate}
        isOpen={engineOpen}
        onToggle={() => setEngineOpen((open) => !open)}
      />
    </section>
  );
}
