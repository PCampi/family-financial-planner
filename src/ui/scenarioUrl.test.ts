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
        '?stocks=abc&lumpSum=&monthly=NaN&indexInflation=yes&rebalance=quarterly&returnModel=cauchy&inflationModel=ou&inflationVol=bad&stocksRet=x&stocksVol=y&bondsRet=z&bondsVol=w&corr=nan&inflation=bad&bondsTax=unknown&paths=many&horizon=NaN&seed=Infinity',
      ),
    ).toEqual(DEFAULT_TRACER_SCENARIO);
  });

  it('round-trips all portfolio, market, inflation, tax, and scale parameters losslessly through URL search strings', () => {
    const hybrid = {
      stocksPct: 80,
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

    const hybridSearch = serializeScenarioToSearch(hybrid);
    expect(hybridSearch).toBe(
      '?stocks=80&lumpSum=250000&monthly=1500&indexInflation=0&rebalance=annual&returnModel=student-t-moderate&inflationModel=stochastic-t&inflationVol=2.5&stocksRet=8.5&stocksVol=18.5&bondsRet=3.5&bondsVol=6.5&corr=-0.25&inflation=2.5&bondsTax=corporate&paths=15000&horizon=30&seed=1337',
    );
    expect(parseScenarioFromSearch(hybridSearch)).toEqual(hybrid);

    const pureDca = {
      stocksPct: 60,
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
    const pureDcaSearch = serializeScenarioToSearch(pureDca);
    expect(pureDcaSearch).toBe(
      '?stocks=60&lumpSum=0&monthly=500&indexInflation=1&rebalance=monthly&returnModel=student-t-severe&inflationModel=constant&inflationVol=1.5&stocksRet=7&stocksVol=16&bondsRet=3&bondsVol=5&corr=0.4&inflation=2&bondsTax=government&paths=25000&horizon=20&seed=42',
    );
    expect(parseScenarioFromSearch(pureDcaSearch)).toEqual(pureDca);

    expect(parseScenarioFromSearch('?returnModel=student-t-mild').returnModel).toBe(
      'student-t-mild',
    );
    expect(parseScenarioFromSearch('?returnModel=gbm').returnModel).toBe('gbm');
  });

  it('clamps out-of-range values to safe inclusive bounds and rounds numeric fields', () => {
    const belowMin = parseScenarioFromSearch(
      '?stocks=-25&lumpSum=-10&monthly=-50&indexInflation=0&rebalance=buy-and-hold&returnModel=gbm&inflationModel=constant&inflationVol=-3&stocksRet=-99&stocksVol=-5&bondsRet=-50&bondsVol=-2&corr=-2.5&inflation=-20&bondsTax=government&paths=100&horizon=0&seed=-7.8',
    );
    expect(belowMin).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.min,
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
      '?stocks=150&lumpSum=999999999&monthly=99999999&indexInflation=1&inflationVol=99&stocksRet=200&stocksVol=300&bondsRet=100&bondsVol=200&corr=3&inflation=90&paths=100000&horizon=120&seed=42.4',
    );
    expect(aboveMax).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.max,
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
      '?stocks=55.6&lumpSum=150000.4&monthly=750.6&inflationVol=2.36&stocksRet=6.74&stocksVol=15.46&bondsRet=2.84&bondsVol=4.66&corr=0.126&inflation=1.84&paths=12345.6&horizon=15.2&seed=10',
    );
    expect(fractionalValid).toEqual({
      stocksPct: 56,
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
      stocksPct: 75,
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
      targetStocksWeight: 0.75,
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
