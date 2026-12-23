import { describe, expect, it } from 'vitest';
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
        '?stocks=abc&lumpSum=&monthly=NaN&indexInflation=yes&rebalance=quarterly&horizon=NaN&seed=Infinity',
      ),
    ).toEqual(DEFAULT_TRACER_SCENARIO);
  });

  it('round-trips hybrid, pure DCA, and rebalancing schedules losslessly through URL search strings', () => {
    const hybrid = {
      stocksPct: 80,
      lumpSumEur: 250_000,
      monthlyContributionEur: 1_500,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'annual' as const,
      horizonYears: 30,
      seed: 1337,
    };

    const hybridSearch = serializeScenarioToSearch(hybrid);
    expect(hybridSearch).toBe(
      '?stocks=80&lumpSum=250000&monthly=1500&indexInflation=0&rebalance=annual&horizon=30&seed=1337',
    );
    expect(parseScenarioFromSearch(hybridSearch)).toEqual(hybrid);

    const pureDca = {
      stocksPct: 60,
      lumpSumEur: 0,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'monthly' as const,
      horizonYears: 20,
      seed: 42,
    };
    const pureDcaSearch = serializeScenarioToSearch(pureDca);
    expect(pureDcaSearch).toBe(
      '?stocks=60&lumpSum=0&monthly=500&indexInflation=1&rebalance=monthly&horizon=20&seed=42',
    );
    expect(parseScenarioFromSearch(pureDcaSearch)).toEqual(pureDca);
  });

  it('clamps out-of-range values to safe inclusive bounds and rounds integer fields', () => {
    const belowMin = parseScenarioFromSearch(
      '?stocks=-25&lumpSum=-10&monthly=-50&indexInflation=0&rebalance=buy-and-hold&horizon=0&seed=-7.8',
    );
    expect(belowMin).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.min,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.min,
      monthlyContributionEur: SCENARIO_BOUNDS.monthlyContributionEur.min,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'buy-and-hold',
      horizonYears: SCENARIO_BOUNDS.horizonYears.min,
      seed: -8,
    });

    const aboveMax = parseScenarioFromSearch(
      '?stocks=150&lumpSum=999999999&monthly=99999999&indexInflation=1&horizon=120&seed=42.4',
    );
    expect(aboveMax).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.max,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.max,
      monthlyContributionEur: SCENARIO_BOUNDS.monthlyContributionEur.max,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'buy-and-hold',
      horizonYears: SCENARIO_BOUNDS.horizonYears.max,
      seed: 42,
    });

    const fractionalValid = parseScenarioFromSearch(
      '?stocks=55.6&lumpSum=150000.4&monthly=750.6&horizon=15.2&seed=10',
    );
    expect(fractionalValid).toEqual({
      stocksPct: 56,
      lumpSumEur: 150_000,
      monthlyContributionEur: 751,
      indexContributionsToInflation: false,
      rebalanceSchedule: 'buy-and-hold',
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
      timeHorizonYears: 12,
      seed: 9,
    });
  });
});
