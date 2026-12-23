import { describe, expect, it } from 'vitest';
import { DEFAULT_SIMULATION_INPUT } from '../domain/types';
import {
  handleWorkerMessage,
  isLatestResponse,
  parseWorkerRequest,
  parseWorkerResponse,
} from './protocol';

describe('Web Worker simulation protocol', () => {
  it('accepts valid requests including inclusive boundaries and rejects malformed or out-of-range requests', () => {
    const valid = { requestId: 1, input: DEFAULT_SIMULATION_INPUT };
    expect(parseWorkerRequest(valid)).toEqual(valid);

    const boundaryValid = {
      requestId: 1,
      input: {
        ...DEFAULT_SIMULATION_INPUT,
        targetStocksWeight: 0,
        initialLumpSumEur: 0,
        monthlyContributionEur: 500,
        indexContributionsToInflation: true,
        stocksVolatility: 0,
        bondsVolatility: 0,
        assetCorrelation: -1,
        stocksTaxRate: 0,
        bondsTaxRate: 1,
      },
    };
    expect(parseWorkerRequest(boundaryValid)).toEqual(boundaryValid);
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: {
          ...DEFAULT_SIMULATION_INPUT,
          targetStocksWeight: 1,
          initialLumpSumEur: 0,
          monthlyContributionEur: 0,
          assetCorrelation: 1,
        },
      }),
    ).not.toBeNull();

    expect(parseWorkerRequest(null)).toBeNull();
    expect(parseWorkerRequest('bad')).toBeNull();
    expect(parseWorkerRequest({ requestId: 0, input: DEFAULT_SIMULATION_INPUT })).toBeNull();
    expect(parseWorkerRequest({ requestId: 1.5, input: DEFAULT_SIMULATION_INPUT })).toBeNull();
    expect(parseWorkerRequest({ requestId: 1, input: null })).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, targetStocksWeight: 1.5 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, initialLumpSumEur: -1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, monthlyContributionEur: -1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, rebalanceSchedule: 'annual' },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, rebalanceSchedule: 'monthly' },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, rebalanceSchedule: 'quarterly' },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, returnModel: 'student-t-mild' },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, returnModel: 'student-t-moderate' },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, returnModel: 'student-t-severe' },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, returnModel: 'cauchy' },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: {
          ...DEFAULT_SIMULATION_INPUT,
          inflationModel: 'stochastic-t',
          inflationVolatility: 0,
        },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, inflationModel: 'ou' },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, inflationVolatility: -0.01 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, indexContributionsToInflation: 'true' },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, timeHorizonYears: 0 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, numPaths: 0 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, assetCorrelation: 2 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, stocksVolatility: -0.1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, bondsVolatility: -0.1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, stocksExpectedReturn: Number.NaN },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: {
          ...DEFAULT_SIMULATION_INPUT,
          stocksExpectedReturn: -0.5,
          bondsExpectedReturn: -0.2,
          inflationRate: -0.1,
        },
      }),
    ).not.toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, stocksExpectedReturn: -1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, bondsExpectedReturn: -1 },
      }),
    ).toBeNull();
    expect(
      parseWorkerRequest({
        requestId: 1,
        input: { ...DEFAULT_SIMULATION_INPUT, inflationRate: -1 },
      }),
    ).toBeNull();
  });

  it('executes valid messages into compact ok responses and catches failures into error envelopes', () => {
    const response = handleWorkerMessage({
      requestId: 7,
      input: { ...DEFAULT_SIMULATION_INPUT, numPaths: 20, timeHorizonYears: 5 },
    });

    expect(response.ok).toBe(true);
    expect(response.requestId).toBe(7);
    expect(parseWorkerResponse(response)).toEqual(response);
    if (response.ok) {
      expect(response.result.yearlySeries).toHaveLength(6);
    }

    const malformedResponse = handleWorkerMessage({ requestId: 9, input: 'invalid' });
    expect(malformedResponse).toEqual({
      requestId: 9,
      ok: false,
      error: 'Invalid simulation request',
    });
    expect(parseWorkerResponse(malformedResponse)).toEqual(malformedResponse);

    const malformedNoId = handleWorkerMessage('garbage');
    expect(malformedNoId).toEqual({
      requestId: 0,
      ok: false,
      error: 'Invalid simulation request',
    });

    const malformedBadId = handleWorkerMessage({ requestId: 'bad', input: null });
    expect(malformedBadId).toEqual({
      requestId: 0,
      ok: false,
      error: 'Invalid simulation request',
    });

    const thrownResponse = handleWorkerMessage(
      { requestId: 4, input: DEFAULT_SIMULATION_INPUT },
      () => {
        throw new Error('boom');
      },
    );
    expect(thrownResponse).toEqual({
      requestId: 4,
      ok: false,
      error: 'boom',
    });

    const nonErrorThrow = handleWorkerMessage(
      { requestId: 5, input: DEFAULT_SIMULATION_INPUT },
      () => {
        throw 'unexpected';
      },
    );
    expect(nonErrorThrow).toEqual({
      requestId: 5,
      ok: false,
      error: 'Simulation failed',
    });
  });

  it('validates worker responses and discards stale requestIds', () => {
    const validAnalytics = {
      realIrrMedian: 0.04,
      realTwrCagrMedian: 0.045,
      nominalTwrCagrMedian: 0.065,
      portfolioVariance: 0.01,
      terminalWealthVariance: 1_000_000,
      maxDrawdownMedian: 0.25,
      timeToRecoveryMedianYears: Number.POSITIVE_INFINITY,
      timeToRecoveryConditionalMeanYears: null,
      unrecoveredPathsPct: 60,
    };

    expect(parseWorkerResponse(null)).toBeNull();
    expect(parseWorkerResponse({ requestId: -1, ok: false, error: 'x' })).toBeNull();
    expect(parseWorkerResponse({ requestId: 1.5, ok: false, error: 'x' })).toBeNull();
    expect(parseWorkerResponse({ requestId: 1, ok: false, error: 123 })).toBeNull();
    expect(parseWorkerResponse({ requestId: 1, ok: true, result: null })).toBeNull();
    expect(parseWorkerResponse({ requestId: 1, ok: true, result: { yearlySeries: 'bad' } })).toBeNull();
    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [null],
          terminalRealMedian: 1,
          terminalNominalMedian: 1,
          analytics: validAnalytics,
        },
      }),
    ).toBeNull();
    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: Number.NaN,
          terminalNominalMedian: 1,
          analytics: validAnalytics,
        },
      }),
    ).toBeNull();
    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: 1,
          terminalNominalMedian: Number.NaN,
          analytics: validAnalytics,
        },
      }),
    ).toBeNull();

    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: 1,
          terminalNominalMedian: 1,
          analytics: validAnalytics,
        },
      }),
    ).not.toBeNull();

    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: 1,
          terminalNominalMedian: 1,
          analytics: { ...validAnalytics, timeToRecoveryMedianYears: 2, timeToRecoveryConditionalMeanYears: 1.5 },
        },
      }),
    ).not.toBeNull();

    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: 1,
          terminalNominalMedian: 1,
          analytics: { ...validAnalytics, timeToRecoveryMedianYears: -1 },
        },
      }),
    ).toBeNull();

    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: {
          yearlySeries: [],
          terminalRealMedian: 1,
          terminalNominalMedian: 1,
          analytics: { ...validAnalytics, timeToRecoveryConditionalMeanYears: -0.5 },
        },
      }),
    ).toBeNull();

    expect(
      parseWorkerResponse({
        requestId: 1,
        ok: true,
        result: { yearlySeries: [], terminalRealMedian: 1, terminalNominalMedian: 1, analytics: null },
      }),
    ).toBeNull();

    expect(parseWorkerResponse({ requestId: 1, ok: 'yes' })).toBeNull();

    const stale = { requestId: 2, ok: false as const, error: 'old' };
    const latest = { requestId: 3, ok: false as const, error: 'new' };
    expect(isLatestResponse(stale, 3)).toBe(false);
    expect(isLatestResponse(latest, 3)).toBe(true);
  });
});
