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
    expect(parseScenarioFromSearch('?stocks=abc&lumpSum=&horizon=NaN&seed=Infinity')).toEqual(
      DEFAULT_TRACER_SCENARIO,
    );
  });

  it('round-trips valid scenarios losslessly through URL search strings', () => {
    const custom = {
      stocksPct: 80,
      lumpSumEur: 250_000,
      horizonYears: 30,
      seed: 1337,
    };

    const search = serializeScenarioToSearch(custom);
    expect(search).toBe('?stocks=80&lumpSum=250000&horizon=30&seed=1337');
    expect(parseScenarioFromSearch(search)).toEqual(custom);
  });

  it('clamps out-of-range values to safe inclusive bounds and rounds integer fields', () => {
    const belowMin = parseScenarioFromSearch('?stocks=-25&lumpSum=10&horizon=0&seed=-7.8');
    expect(belowMin).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.min,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.min,
      horizonYears: SCENARIO_BOUNDS.horizonYears.min,
      seed: -8,
    });

    const aboveMax = parseScenarioFromSearch('?stocks=150&lumpSum=999999999&horizon=120&seed=42.4');
    expect(aboveMax).toEqual({
      stocksPct: SCENARIO_BOUNDS.stocksPct.max,
      lumpSumEur: SCENARIO_BOUNDS.lumpSumEur.max,
      horizonYears: SCENARIO_BOUNDS.horizonYears.max,
      seed: 42,
    });

    const fractionalValid = parseScenarioFromSearch('?stocks=55.6&lumpSum=150000.4&horizon=15.2&seed=10');
    expect(fractionalValid).toEqual({
      stocksPct: 56,
      lumpSumEur: 150_000,
      horizonYears: 15,
      seed: 10,
    });
  });

  it('maps a tracer scenario onto a complete domain SimulationInput', () => {
    const input = scenarioToSimulationInput({
      stocksPct: 75,
      lumpSumEur: 120_000,
      horizonYears: 12,
      seed: 9,
    });

    expect(input).toEqual({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.75,
      initialLumpSumEur: 120_000,
      timeHorizonYears: 12,
      seed: 9,
    });
  });
});
