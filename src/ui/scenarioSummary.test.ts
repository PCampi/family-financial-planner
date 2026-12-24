import { describe, expect, it } from 'vitest';
import { DEFAULT_TRACER_SCENARIO, type TracerScenario } from './scenarioUrl';
import {
  BONDS_TAX_SUMMARY,
  REBALANCE_LABELS,
  RETURN_MODEL_LABELS,
  describeContributionStrategy,
  describeInflationModel,
  formatMarketAssumptionsSummary,
  formatPlanHeaderSummary,
  formatSimulationEngineSummary,
  isMarketAssumptionsCustomized,
  isSimulationEngineCustomized,
} from './scenarioSummary';

function withScenario(patch: Partial<TracerScenario>): TracerScenario {
  return { ...DEFAULT_TRACER_SCENARIO, ...patch };
}

describe('scenarioSummary', () => {
  describe('label maps', () => {
    it('exposes Glossary-aligned labels for rebalancing, return models, and bonds tax profiles', () => {
      expect(REBALANCE_LABELS).toEqual({
        'buy-and-hold': 'Buy-and-Hold',
        annual: 'Annual Rebalancing',
        monthly: 'Monthly Rebalancing',
      });
      expect(RETURN_MODEL_LABELS).toEqual({
        gbm: 'Log-Normal (GBM)',
        'student-t-mild': 'Fat-Tailed (Student-t) — Mild (ν = 10)',
        'student-t-moderate': 'Fat-Tailed (Student-t) — Moderate (ν = 5)',
        'student-t-severe': 'Fat-Tailed (Student-t) — Severe (ν = 3)',
      });
      expect(BONDS_TAX_SUMMARY).toEqual({
        government: 'Gov Bonds 12.5%',
        corporate: 'Corp Bonds 26%',
      });
    });
  });

  describe('describeContributionStrategy', () => {
    it('describes lump sum, recurring DCA, combined contributions, and zero-capital fallback', () => {
      expect(describeContributionStrategy(withScenario({ lumpSumEur: 100_000, monthlyContributionEur: 0 }))).toBe(
        'Lump Sum',
      );
      expect(describeContributionStrategy(withScenario({ lumpSumEur: 0, monthlyContributionEur: 1 }))).toBe(
        'Dollar-Cost Averaging',
      );
      expect(describeContributionStrategy(withScenario({ lumpSumEur: 1, monthlyContributionEur: 1 }))).toBe(
        'Lump Sum + Dollar-Cost Averaging',
      );
      expect(describeContributionStrategy(withScenario({ lumpSumEur: 0, monthlyContributionEur: 0 }))).toBe(
        'Lump Sum',
      );
    });
  });

  describe('describeInflationModel', () => {
    it('describes constant inflation with its annual rate', () => {
      expect(
        describeInflationModel(
          withScenario({ inflationModel: 'constant', inflationRatePct: 2, inflationVolatilityPct: 3.5 }),
        ),
      ).toBe('Constant Inflation (2%)');
    });

    it('describes stochastic fat-tailed inflation with its target rate and volatility', () => {
      expect(
        describeInflationModel(
          withScenario({ inflationModel: 'stochastic-t', inflationRatePct: 2.5, inflationVolatilityPct: 1.8 }),
        ),
      ).toBe('Stochastic Fat-Tailed Inflation (2.5%, σ = 1.8%)');
    });
  });

  describe('formatPlanHeaderSummary', () => {
    it('formats Tier 1 highlights including single-period allocation and horizon', () => {
      expect(formatPlanHeaderSummary(DEFAULT_TRACER_SCENARIO)).toBe(
        '60/40 (20 yrs) · Lump Sum · Buy-and-Hold · Gov Bonds 12.5%',
      );

      expect(
        formatPlanHeaderSummary(
          withScenario({
            allocationSchedule: [{ endYear: 1, targetStocksWeight: 0.6 }],
            horizonYears: 1,
          }),
        ),
      ).toBe('60/40 (1 yr) · Lump Sum · Buy-and-Hold · Gov Bonds 12.5%');

      expect(
        formatPlanHeaderSummary(
          withScenario({
            allocationSchedule: [{ endYear: 2, targetStocksWeight: 0.6 }],
            horizonYears: 2,
          }),
        ),
      ).toBe('60/40 (2 yrs) · Lump Sum · Buy-and-Hold · Gov Bonds 12.5%');

      expect(
        formatPlanHeaderSummary(
          withScenario({
            allocationSchedule: [{ endYear: 15, targetStocksWeight: 0.654 }],
            horizonYears: 15,
            lumpSumEur: 25_000,
            monthlyContributionEur: 800,
            rebalanceSchedule: 'annual',
            bondsTaxProfile: 'corporate',
            returnModel: 'student-t-severe',
            inflationModel: 'stochastic-t',
            numPaths: 25_000,
          }),
        ),
      ).toBe('65/35 (15 yrs) · Lump Sum + Dollar-Cost Averaging · Annual Rebalancing · Corp Bonds 26%');
    });

    it('formats multi-period allocation schedules without duplicating Tier 2 assumptions', () => {
      expect(
        formatPlanHeaderSummary(
          withScenario({
            allocationSchedule: [
              { endYear: 10, targetStocksWeight: 0.9 },
              { endYear: 25, targetStocksWeight: 0.1 },
            ],
            horizonYears: 25,
            lumpSumEur: 0,
            monthlyContributionEur: 1_000,
            rebalanceSchedule: 'monthly',
            bondsTaxProfile: 'government',
            numPaths: 15_000,
          }),
        ),
      ).toBe('90/10 (Y1–10) → 10/90 (Y11–25) · Dollar-Cost Averaging · Monthly Rebalancing · Gov Bonds 12.5%');
    });
  });

  describe('formatMarketAssumptionsSummary', () => {
    it('formats default market and constant inflation assumptions', () => {
      expect(formatMarketAssumptionsSummary(DEFAULT_TRACER_SCENARIO)).toBe(
        'Stocks 7%/16% · Bonds 3%/5% · ρ 0 · Log-Normal (GBM) · Constant Inflation (2%)',
      );
    });

    it('reflects fat-tailed presets, correlation, and stochastic inflation dynamically', () => {
      expect(
        formatMarketAssumptionsSummary(
          withScenario({
            stocksReturnPct: 8.5,
            stocksVolatilityPct: 18,
            bondsReturnPct: 3.5,
            bondsVolatilityPct: 6,
            assetCorrelation: -0.25,
            returnModel: 'student-t-mild',
            inflationModel: 'stochastic-t',
            inflationRatePct: 2.5,
            inflationVolatilityPct: 2.2,
          }),
        ),
      ).toBe(
        'Stocks 8.5%/18% · Bonds 3.5%/6% · ρ -0.25 · Fat-Tailed (Student-t) — Mild (ν = 10) · Stochastic Fat-Tailed Inflation (2.5%, σ = 2.2%)',
      );

      expect(
        formatMarketAssumptionsSummary(withScenario({ returnModel: 'student-t-moderate' })),
      ).toContain('Fat-Tailed (Student-t) — Moderate (ν = 5)');
      expect(
        formatMarketAssumptionsSummary(withScenario({ returnModel: 'student-t-severe' })),
      ).toContain('Fat-Tailed (Student-t) — Severe (ν = 3)');
    });
  });

  describe('formatSimulationEngineSummary', () => {
    it('formats path counts with Italian thousands grouping', () => {
      expect(formatSimulationEngineSummary(DEFAULT_TRACER_SCENARIO)).toBe('5.000 paths');
      expect(formatSimulationEngineSummary(withScenario({ numPaths: 25_000 }))).toBe('25.000 paths');
      expect(formatSimulationEngineSummary(withScenario({ numPaths: 500 }))).toBe('500 paths');
    });
  });

  describe('isMarketAssumptionsCustomized', () => {
    it('returns false for defaults and when only non-market fields change', () => {
      expect(isMarketAssumptionsCustomized(DEFAULT_TRACER_SCENARIO)).toBe(false);
      expect(
        isMarketAssumptionsCustomized(
          withScenario({
            lumpSumEur: 200_000,
            monthlyContributionEur: 1_000,
            indexContributionsToInflation: true,
            rebalanceSchedule: 'annual',
            bondsTaxProfile: 'corporate',
            horizonYears: 30,
            allocationSchedule: [{ endYear: 30, targetStocksWeight: 0.8 }],
            rebalanceOnPeriodChange: false,
            numPaths: 25_000,
            seed: 99,
          }),
        ),
      ).toBe(false);
    });

    it('ignores inactive inflationVolatilityPct while inflationModel is constant', () => {
      expect(
        isMarketAssumptionsCustomized(
          withScenario({
            inflationModel: 'constant',
            inflationVolatilityPct: 4.5,
          }),
        ),
      ).toBe(false);
    });

    it('detects changes to each always-active market and inflation parameter', () => {
      const overrides: readonly Partial<TracerScenario>[] = [
        { stocksReturnPct: 8 },
        { stocksVolatilityPct: 20 },
        { bondsReturnPct: 4 },
        { bondsVolatilityPct: 7 },
        { assetCorrelation: 0.3 },
        { returnModel: 'student-t-moderate' },
        { inflationRatePct: 3 },
        { inflationModel: 'stochastic-t' },
      ];

      for (const patch of overrides) {
        expect(isMarketAssumptionsCustomized(withScenario(patch))).toBe(true);
      }
    });

    it('compares inflationVolatilityPct when stochastic inflation is active', () => {
      const stochasticDefaults = withScenario({
        inflationModel: 'stochastic-t',
        inflationVolatilityPct: 1.5,
      });

      expect(isMarketAssumptionsCustomized({ ...stochasticDefaults }, stochasticDefaults)).toBe(false);
      expect(
        isMarketAssumptionsCustomized(
          { ...stochasticDefaults, inflationVolatilityPct: 2.5 },
          stochasticDefaults,
        ),
      ).toBe(true);
    });
  });

  describe('isSimulationEngineCustomized', () => {
    it('returns false for default path count and non-engine changes, true when numPaths differs', () => {
      expect(isSimulationEngineCustomized(DEFAULT_TRACER_SCENARIO)).toBe(false);
      expect(
        isSimulationEngineCustomized(
          withScenario({
            lumpSumEur: 50_000,
            stocksReturnPct: 9,
            seed: 123,
          }),
        ),
      ).toBe(false);
      expect(isSimulationEngineCustomized(withScenario({ numPaths: 10_000 }))).toBe(true);

      const customDefaults = withScenario({ numPaths: 10_000 });
      expect(isSimulationEngineCustomized(withScenario({ numPaths: 10_000 }), customDefaults)).toBe(false);
      expect(isSimulationEngineCustomized(DEFAULT_TRACER_SCENARIO, customDefaults)).toBe(true);
    });
  });
});
