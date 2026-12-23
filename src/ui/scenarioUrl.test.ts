import { describe, expect, it } from 'vitest';
import { BONDS_TAX_RATES } from '../domain/tax';
import { DEFAULT_SIMULATION_INPUT } from '../domain/types';
import {
  DEFAULT_TRACER_SCENARIO,
  SCENARIO_BOUNDS,
  parseScenarioFromSearch,
  scenarioToSimulationInput,
  serializeScenarioToSearch,
} from './scenarioUrl';

describe('URL query-parameter scenario persistence', () => {
  it('returns default scenario for empty or malformed query parameters', () => {
    expect(parseScenarioFromSearch('')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(
      parseScenarioFromSearch(
        '?periods=bad&rebalanceOnPeriodChange=maybe&lumpSum=&monthly=NaN&indexInflation=yes&rebalance=quarterly&returnModel=cauchy&inflationModel=ou&inflationVol=bad&stocksRet=x&stocksVol=y&bondsRet=z&bondsVol=w&corr=nan&inflation=bad&bondsTax=unknown&paths=many&horizon=NaN&seed=Infinity',
      ),
    ).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10:80,10:40')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10:80,5:40')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=0:80')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=61:80')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10.5:80')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10:abc')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=:80')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10:')).toEqual(DEFAULT_TRACER_SCENARIO);
    expect(parseScenarioFromSearch('?periods=10')).toEqual(DEFAULT_TRACER_SCENARIO);
  });

  it('round-trips single-period and multi-period scenarios losslessly through URL search strings', () => {
    const multiPeriod = {
      allocationSchedule: [
        { endYear: 15, targetStocksWeight: 0.8 },
        { endYear: 25, targetStocksWeight: 0.5 },
        { endYear: 30, targetStocksWeight: 0.2 },
      ],
      rebalanceOnPeriodChange: false,
      lumpSumEur: 250_000,
      monthlyContributionEur: 1_500,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'annual' as const,
      returnModel: 'student-t-moderate' as const,
      inflationModel: 'stochastic-t' as const,
      inflationVolatilityPct: 2.5,
      stocksReturnPct: 8.5,
      stocksVolatilityPct: 18.5,
      bondsReturnPct: 3.5,
      bondsVolatilityPct: 6.5,
      assetCorrelation: -0.25,
      inflationRatePct: 2.5,
      bondsTaxProfile: 'corporate' as const,
      numPaths: 15_000,
      horizonYears: 30,
      seed: 1337,
    };

    const multiSearch = serializeScenarioToSearch(multiPeriod);
    expect(multiSearch).toBe(
      '?periods=15%3A80%2C25%3A50%2C30%3A20&rebalanceOnPeriodChange=0&lumpSum=250000&monthly=1500&indexInflation=0&rebalance=annual&returnModel=student-t-moderate&inflationModel=stochastic-t&inflationVol=2.5&stocksRet=8.5&stocksVol=18.5&bondsRet=3.5&bondsVol=6.5&corr=-0.25&inflation=2.5&bondsTax=corporate&paths=15000&horizon=30&seed=1337',
    );
    expect(parseScenarioFromSearch(multiSearch)).toEqual(multiPeriod);

    const singlePeriod = {
      allocationSchedule: [{ endYear: 20, targetStocksWeight: 0.6 }],
      rebalanceOnPeriodChange: true,
      lumpSumEur: 0,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'monthly' as const,
      returnModel: 'student-t-severe' as const,
      inflationModel: 'constant' as const,
      inflationVolatilityPct: 1.5,
      stocksReturnPct: 7,
      stocksVolatilityPct: 16,
      bondsReturnPct: 3,
      bondsVolatilityPct: 5,
      assetCorrelation: 0.4,
      inflationRatePct: 2,
      bondsTaxProfile: 'government' as const,
      numPaths: 25_000,
      horizonYears: 20,
      seed: 42,
    };
    const singleSearch = serializeScenarioToSearch(singlePeriod);
    expect(singleSearch).toBe(
      '?periods=20%3A60&rebalanceOnPeriodChange=1&lumpSum=0&monthly=500&indexInflation=1&rebalance=monthly&returnModel=student-t-severe&inflationModel=constant&inflationVol=1.5&stocksRet=7&stocksVol=16&bondsRet=3&bondsVol=5&corr=0.4&inflation=2&bondsTax=government&paths=25000&horizon=20&seed=42',
    );
    expect(parseScenarioFromSearch(singleSearch)).toEqual(singlePeriod);

    // Omitting horizon syncs horizonYears to the final period endYear
    const periodsOnly = parseScenarioFromSearch('?periods=10:80,15:30');
    expect(periodsOnly.horizonYears).toBe(15);
    expect(periodsOnly.allocationSchedule).toEqual([
      { endYear: 10, targetStocksWeight: 0.8 },
      { endYear: 15, targetStocksWeight: 0.3 },
    ]);
    expect(periodsOnly.rebalanceOnPeriodChange).toBe(true);

    // Omitting periods uses horizonYears for the default single period
    const horizonOnly = parseScenarioFromSearch('?horizon=12');
    expect(horizonOnly.horizonYears).toBe(12);
    expect(horizonOnly.allocationSchedule).toEqual([{ endYear: 12, targetStocksWeight: 0.6 }]);

    expect(parseScenarioFromSearch('?returnModel=student-t-mild').returnModel).toBe(
      'student-t-mild',
    );
    expect(parseScenarioFromSearch('?returnModel=gbm').returnModel).toBe('gbm');
  });

  it('clamps out-of-range values to safe inclusive bounds and rounds numeric fields', () => {
    const belowMin = parseScenarioFromSearch(
      '?periods=1:-25&rebalanceOnPeriodChange=0&lumpSum=-10&monthly=-50&indexInflation=0&rebalance=buy-and-hold&returnModel=gbm&inflationModel=constant&inflationVol=-3&stocksRet=-99&stocksVol=-5&bondsRet=-50&bondsVol=-2&corr=-2.5&inflation=-20&bondsTax=government&paths=100&horizon=0&seed=-7.8',
    );
    expect(belowMin).toEqual({
      allocationSchedule: [{ endYear: 1, targetStocksWeight: 0 }],
      rebalanceOnPeriodChange: false,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.min,
      monthlyContributionEur: SCENARIO_BOUNDS.monthlyContributionEur.min,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'buy-and-hold',
      returnModel: 'gbm',
      inflationModel: 'constant',
      inflationVolatilityPct: SCENARIO_BOUNDS.inflationVolatilityPct.min,
      stocksReturnPct: SCENARIO_BOUNDS.stocksReturnPct.min,
      stocksVolatilityPct: SCENARIO_BOUNDS.stocksVolatilityPct.min,
      bondsReturnPct: SCENARIO_BOUNDS.bondsReturnPct.min,
      bondsVolatilityPct: SCENARIO_BOUNDS.bondsVolatilityPct.min,
      assetCorrelation: SCENARIO_BOUNDS.assetCorrelation.min,
      inflationRatePct: SCENARIO_BOUNDS.inflationRatePct.min,
      bondsTaxProfile: 'government',
      numPaths: SCENARIO_BOUNDS.numPaths.min,
      horizonYears: SCENARIO_BOUNDS.horizonYears.min,
      seed: -8,
    });

    const aboveMax = parseScenarioFromSearch(
      '?periods=60:150&rebalanceOnPeriodChange=1&lumpSum=999999999&monthly=99999999&indexInflation=1&inflationVol=99&stocksRet=200&stocksVol=300&bondsRet=100&bondsVol=200&corr=3&inflation=90&paths=100000&horizon=120&seed=42.4',
    );
    expect(aboveMax).toEqual({
      allocationSchedule: [{ endYear: 60, targetStocksWeight: 1 }],
      rebalanceOnPeriodChange: true,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.max,
      monthlyContributionEur: SCENARIO_BOUNDS.monthlyContributionEur.max,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'buy-and-hold',
      returnModel: 'gbm',
      inflationModel: 'constant',
      inflationVolatilityPct: SCENARIO_BOUNDS.inflationVolatilityPct.max,
      stocksReturnPct: SCENARIO_BOUNDS.stocksReturnPct.max,
      stocksVolatilityPct: SCENARIO_BOUNDS.stocksVolatilityPct.max,
      bondsReturnPct: SCENARIO_BOUNDS.bondsReturnPct.max,
      bondsVolatilityPct: SCENARIO_BOUNDS.bondsVolatilityPct.max,
      assetCorrelation: SCENARIO_BOUNDS.assetCorrelation.max,
      inflationRatePct: SCENARIO_BOUNDS.inflationRatePct.max,
      bondsTaxProfile: 'government',
      numPaths: SCENARIO_BOUNDS.numPaths.max,
      horizonYears: SCENARIO_BOUNDS.horizonYears.max,
      seed: 42,
    });

    const fractionalValid = parseScenarioFromSearch(
      '?periods=15:55.6&lumpSum=150000.4&monthly=750.6&inflationVol=2.36&stocksRet=6.74&stocksVol=15.46&bondsRet=2.84&bondsVol=4.66&corr=0.126&inflation=1.84&paths=12345.6&horizon=15.2&seed=10',
    );
    expect(fractionalValid).toEqual({
      allocationSchedule: [{ endYear: 15, targetStocksWeight: 0.56 }],
      rebalanceOnPeriodChange: true,
      lumpSumEur: 150_000,
      monthlyContributionEur: 751,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'buy-and-hold',
      returnModel: 'gbm',
      inflationModel: 'constant',
      inflationVolatilityPct: 2.4,
      stocksReturnPct: 6.7,
      stocksVolatilityPct: 15.5,
      bondsReturnPct: 2.8,
      bondsVolatilityPct: 4.7,
      assetCorrelation: 0.13,
      inflationRatePct: 1.8,
      bondsTaxProfile: 'government',
      numPaths: 12_346,
      horizonYears: 15,
      seed: 10,
    });
  });

  it('maps a tracer scenario onto a complete domain SimulationInput', () => {
    const input = scenarioToSimulationInput({
      allocationSchedule: [
        { endYear: 8, targetStocksWeight: 0.75 },
        { endYear: 12, targetStocksWeight: 0.35 },
      ],
      rebalanceOnPeriodChange: false,
      lumpSumEur: 0,
      monthlyContributionEur: 800,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'annual',
      returnModel: 'student-t-severe',
      inflationModel: 'stochastic-t',
      inflationVolatilityPct: 2.5,
      stocksReturnPct: 8.5,
      stocksVolatilityPct: 18,
      bondsReturnPct: 4,
      bondsVolatilityPct: 6.5,
      assetCorrelation: -0.3,
      inflationRatePct: 3.5,
      bondsTaxProfile: 'corporate',
      numPaths: 10_000,
      horizonYears: 12,
      seed: 9,
    });

    expect(input).toEqual({
      ...DEFAULT_SIMULATION_INPUT,
      allocationSchedule: [
        { endYear: 8, targetStocksWeight: 0.75 },
        { endYear: 12, targetStocksWeight: 0.35 },
      ],
      rebalanceOnPeriodChange: false,
      initialLumpSumEur: 0,
      monthlyContributionEur: 800,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'annual',
      returnModel: 'student-t-severe',
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.025,
      stocksExpectedReturn: 0.085,
      stocksVolatility: 0.18,
      bondsExpectedReturn: 0.04,
      bondsVolatility: 0.065,
      assetCorrelation: -0.3,
      inflationRate: 0.035,
      bondsTaxRate: BONDS_TAX_RATES.corporate,
      numPaths: 10_000,
      timeHorizonYears: 12,
      seed: 9,
    });
  });
});
