import type { BondsTaxProfile, RebalanceSchedule, ReturnModel } from '../domain/types';
import { formatAllocationScheduleSummary, formatInteger } from './format';
import { DEFAULT_TRACER_SCENARIO, type TracerScenario } from './scenarioUrl';

export const REBALANCE_LABELS: Readonly<Record<RebalanceSchedule, string>> = {
  'buy-and-hold': 'Buy-and-Hold',
  annual: 'Annual Rebalancing',
  monthly: 'Monthly Rebalancing',
};

export const RETURN_MODEL_LABELS: Readonly<Record<ReturnModel, string>> = {
  gbm: 'Log-Normal (GBM)',
  'student-t-mild': 'Fat-Tailed (Student-t) — Mild (ν = 10)',
  'student-t-moderate': 'Fat-Tailed (Student-t) — Moderate (ν = 5)',
  'student-t-severe': 'Fat-Tailed (Student-t) — Severe (ν = 3)',
};

export const BONDS_TAX_SUMMARY: Readonly<Record<BondsTaxProfile, string>> = {
  government: 'Gov Bonds 12.5%',
  corporate: 'Corp Bonds 26%',
};

const MARKET_ASSUMPTION_KEYS = [
  'stocksReturnPct',
  'stocksVolatilityPct',
  'bondsReturnPct',
  'bondsVolatilityPct',
  'assetCorrelation',
  'returnModel',
  'inflationRatePct',
  'inflationModel',
] as const satisfies readonly (keyof TracerScenario)[];

export function describeContributionStrategy(scenario: TracerScenario): string {
  if (scenario.lumpSumEur > 0 && scenario.monthlyContributionEur > 0) {
    return 'Lump Sum + Dollar-Cost Averaging';
  }
  if (scenario.monthlyContributionEur > 0) {
    return 'Dollar-Cost Averaging';
  }
  return 'Lump Sum';
}

export function describeInflationModel(scenario: TracerScenario): string {
  if (scenario.inflationModel === 'stochastic-t') {
    return `Stochastic Fat-Tailed Inflation (${scenario.inflationRatePct}%, σ = ${scenario.inflationVolatilityPct}%)`;
  }
  return `Constant Inflation (${scenario.inflationRatePct}%)`;
}

function formatPlanAllocation(scenario: TracerScenario): string {
  const { allocationSchedule, horizonYears } = scenario;
  if (allocationSchedule.length === 1) {
    const stocksPct = Math.round(allocationSchedule[0]!.targetStocksWeight * 100);
    const unit = horizonYears === 1 ? 'yr' : 'yrs';
    return `${stocksPct}/${100 - stocksPct} (${horizonYears} ${unit})`;
  }
  return formatAllocationScheduleSummary(allocationSchedule);
}

export function formatPlanHeaderSummary(scenario: TracerScenario): string {
  return [
    formatPlanAllocation(scenario),
    describeContributionStrategy(scenario),
    REBALANCE_LABELS[scenario.rebalanceSchedule],
    BONDS_TAX_SUMMARY[scenario.bondsTaxProfile],
  ].join(' · ');
}

export function formatMarketAssumptionsSummary(scenario: TracerScenario): string {
  return [
    `Stocks ${scenario.stocksReturnPct}%/${scenario.stocksVolatilityPct}%`,
    `Bonds ${scenario.bondsReturnPct}%/${scenario.bondsVolatilityPct}%`,
    `ρ ${scenario.assetCorrelation}`,
    RETURN_MODEL_LABELS[scenario.returnModel],
    describeInflationModel(scenario),
  ].join(' · ');
}

export function formatSimulationEngineSummary(scenario: TracerScenario): string {
  return `${formatInteger(scenario.numPaths)} paths`;
}

export function isMarketAssumptionsCustomized(
  scenario: TracerScenario,
  defaults: TracerScenario = DEFAULT_TRACER_SCENARIO,
): boolean {
  if (MARKET_ASSUMPTION_KEYS.some((key) => scenario[key] !== defaults[key])) {
    return true;
  }
  return (
    scenario.inflationModel !== 'constant' &&
    scenario.inflationVolatilityPct !== defaults.inflationVolatilityPct
  );
}

export function isSimulationEngineCustomized(
  scenario: TracerScenario,
  defaults: TracerScenario = DEFAULT_TRACER_SCENARIO,
): boolean {
  return scenario.numPaths !== defaults.numPaths;
}
