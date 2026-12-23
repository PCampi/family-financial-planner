import { describe, expect, it } from 'vitest';
import { DEFAULT_SIMULATION_INPUT, type SimulationInput } from './types';
import { runSimulation } from './simulate';

describe('Deterministic GBM Monte Carlo simulator', () => {
  it('produces bit-identical results for identical inputs and seeds, and diverges for different seeds', () => {
    expect(DEFAULT_SIMULATION_INPUT.numPaths).toBe(5_000);
    const fastDefault = { ...DEFAULT_SIMULATION_INPUT, numPaths: 500 };
    const first = runSimulation(fastDefault);
    const second = runSimulation(fastDefault);
    const differentSeed = runSimulation({ ...fastDefault, seed: 99 });

    expect(first).toEqual(second);
    expect(first.terminalRealMedian).not.toBe(differentSeed.terminalRealMedian);
    expect(first.yearlySeries.map((point) => point.year)).toEqual(
      Array.from({ length: DEFAULT_SIMULATION_INPUT.timeHorizonYears + 1 }, (_, i) => i),
    );
    expect(first.yearlySeries[0]).toEqual({
      year: 0,
      realP2_5: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
      realP5: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
      realP50: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
      realP95: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
      realP97_5: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
      nominalP50: DEFAULT_SIMULATION_INPUT.initialLumpSumEur,
    });
  });

  it('matches hand-derived closed-form compounding minus Italian UCITS ETF tax under zero volatility', () => {
    const input: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      initialLumpSumEur: 100_000,
      timeHorizonYears: 10,
      numPaths: 50,
      stocksExpectedReturn: 0.1,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.04,
      bondsVolatility: 0,
      inflationRate: 0.02,
    };

    const result = runSimulation(input);

    // Independent analytical derivation for T = 10 years:
    // Stocks: 60,000 * 1.1^10, gain taxed at 26%
    const stocksGross = 60_000 * 1.1 ** 10;
    const stocksNet = stocksGross - (stocksGross - 60_000) * 0.26;
    // Bonds: 40,000 * 1.04^10, gain taxed at 12.5%
    const bondsGross = 40_000 * 1.04 ** 10;
    const bondsNet = bondsGross - (bondsGross - 40_000) * 0.125;
    const expectedNominal = stocksNet + bondsNet;
    const expectedReal = expectedNominal / 1.02 ** 10;

    expect(result.terminalNominalMedian).toBeCloseTo(expectedNominal, 4);
    expect(result.terminalRealMedian).toBeCloseTo(expectedReal, 4);

    const terminalPoint = result.yearlySeries[10];
    expect(terminalPoint?.realP5).toBeCloseTo(expectedReal, 4);
    expect(terminalPoint?.realP50).toBeCloseTo(expectedReal, 4);
    expect(terminalPoint?.realP95).toBeCloseTo(expectedReal, 4);
    expect(terminalPoint?.nominalP50).toBeCloseTo(expectedNominal, 4);
  });

  it('scales linearly with Initial Lump Sum (homogeneity of degree 1)', () => {
    const base = runSimulation({ ...DEFAULT_SIMULATION_INPUT, initialLumpSumEur: 100_000, numPaths: 200 });
    const doubled = runSimulation({ ...DEFAULT_SIMULATION_INPUT, initialLumpSumEur: 200_000, numPaths: 200 });

    expect(doubled.terminalRealMedian).toBeCloseTo(base.terminalRealMedian * 2, 4);
    expect(doubled.terminalNominalMedian).toBeCloseTo(base.terminalNominalMedian * 2, 4);
    for (let i = 0; i < base.yearlySeries.length; i += 1) {
      const b = base.yearlySeries[i];
      const d = doubled.yearlySeries[i];
      expect(d?.realP5).toBeCloseTo((b?.realP5 ?? 0) * 2, 4);
      expect(d?.realP50).toBeCloseTo((b?.realP50 ?? 0) * 2, 4);
      expect(d?.realP95).toBeCloseTo((b?.realP95 ?? 0) * 2, 4);
    }
  });

  it('satisfies percentile ordering and Real Wealth < Nominal Wealth under positive inflation', () => {
    const result = runSimulation({ ...DEFAULT_SIMULATION_INPUT, numPaths: 300, inflationRate: 0.03 });

    for (const point of result.yearlySeries) {
      expect(point.realP2_5).toBeLessThanOrEqual(point.realP5);
      expect(point.realP5).toBeLessThanOrEqual(point.realP50);
      expect(point.realP50).toBeLessThanOrEqual(point.realP95);
      expect(point.realP95).toBeLessThanOrEqual(point.realP97_5);
      if (point.year > 0) {
        expect(point.realP50).toBeLessThan(point.nominalP50);
      }
    }
    expect(result.terminalRealMedian).toBeLessThan(result.terminalNominalMedian);
  });

  it('handles 100% Stocks and 100% Bonds edge allocations with their respective tax rates', () => {
    const zeroVolBase: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 50_000,
      timeHorizonYears: 5,
      numPaths: 10,
      stocksExpectedReturn: 0.08,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.08,
      bondsVolatility: 0,
      inflationRate: 0,
    };

    const allStocks = runSimulation({ ...zeroVolBase, targetStocksWeight: 1 });
    const allBonds = runSimulation({ ...zeroVolBase, targetStocksWeight: 0 });

    // Same gross growth, but Bonds pay 12.5% tax vs Stocks 26% tax
    const gross = 50_000 * 1.08 ** 5;
    const gain = gross - 50_000;
    expect(allStocks.terminalNominalMedian).toBeCloseTo(gross - gain * 0.26, 4);
    expect(allBonds.terminalNominalMedian).toBeCloseTo(gross - gain * 0.125, 4);
    expect(allBonds.terminalRealMedian).toBeGreaterThan(allStocks.terminalRealMedian);
  });

  it('respects asset correlation in multi-asset shocks', () => {
    const base: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.5,
      timeHorizonYears: 10,
      numPaths: 400,
      stocksVolatility: 0.2,
      bondsVolatility: 0.2,
      inflationRate: 0,
    };

    const positiveCorr = runSimulation({ ...base, assetCorrelation: 0.95 });
    const negativeCorr = runSimulation({ ...base, assetCorrelation: -0.95 });

    // Negative correlation diversifies portfolio variance, narrowing the p5-p95 spread
    const posLast = positiveCorr.yearlySeries[10]!;
    const negLast = negativeCorr.yearlySeries[10]!;
    expect(negLast.realP95 - negLast.realP5).toBeLessThan(posLast.realP95 - posLast.realP5);
  });

  it('applies Ito volatility drag (-0.5 * sigma^2) so zero-return volatile median falls below initial capital', () => {
    // Under GBM with r = 0, sigma = 0.40, T = 10, exact median gross wealth is 100,000 * exp(-0.5 * 0.16 * 10) = 44,932.90
    const result = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 100_000,
      timeHorizonYears: 10,
      numPaths: 1_000,
      stocksExpectedReturn: 0,
      stocksVolatility: 0.4,
      inflationRate: 0,
    });

    expect(result.terminalRealMedian).toBeLessThan(60_000);
    expect(result.terminalRealMedian).toBeGreaterThan(30_000);
  });

  it('computes exact interpolated percentiles and correlated Cholesky shocks for an injected PRNG', () => {
    // 3 paths, 1 year (12 monthly draws per path = 36 total draws)
    // Path 0: constant z1 = -1, z2 = 0
    // Path 1: constant z1 = 0,  z2 = 1
    // Path 2: constant z1 = 1,  z2 = 1
    const shocksByPath: readonly (readonly [number, number])[] = [
      [-1, 0],
      [0, 1],
      [1, 1],
    ];
    let drawCount = 0;
    const injectedPrng = {
      nextUniform: () => 0.5,
      nextStandardNormalPair: () => {
        const pathIndex = Math.floor(drawCount / 12);
        drawCount += 1;
        return shocksByPath[pathIndex]!;
      },
    };

    const input: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.5,
      initialLumpSumEur: 200_000,
      timeHorizonYears: 1,
      numPaths: 3,
      stocksExpectedReturn: 0,
      stocksVolatility: 0.12,
      bondsExpectedReturn: 0,
      bondsVolatility: 0.12,
      assetCorrelation: 0.6, // sqrt(1 - 0.6^2) = 0.8 exact
      inflationRate: 0,
    };

    const result = runSimulation(input, injectedPrng);
    expect(drawCount).toBe(36);

    // Exact analytical 1-year terminal net wealth for each path (sigma = 0.12, dt = 1/12):
    // 12 identical monthly steps multiply price by exp(-0.5 * 0.12^2 + 0.12 * sqrt(12) * shock)
    const sigma = 0.12;
    const expectedPathNet = shocksByPath.map(([z1, z2]) => {
      const stocksPrice = Math.exp(-0.5 * sigma * sigma + sigma * Math.sqrt(12) * z1);
      const bondsShock = 0.6 * z1 + 0.8 * z2;
      const bondsPrice = Math.exp(-0.5 * sigma * sigma + sigma * Math.sqrt(12) * bondsShock);
      const sGross = 100_000 * stocksPrice;
      const sNet = sGross - Math.max(0, sGross - 100_000) * 0.26;
      const bGross = 100_000 * bondsPrice;
      const bNet = bGross - Math.max(0, bGross - 100_000) * 0.125;
      return sNet + bNet;
    });
    const sorted = [...expectedPathNet].sort((a, b) => a - b);

    // Linear interpolation on 3 sorted values (lastIndex = 2):
    // p5 => pos = 0.10 => sorted[0] + 0.10 * (sorted[1] - sorted[0])
    // p50 => pos = 1.00 => sorted[1]
    // p95 => pos = 1.90 => sorted[1] + 0.90 * (sorted[2] - sorted[1])
    const expectedP5 = sorted[0]! + 0.1 * (sorted[1]! - sorted[0]!);
    const expectedP50 = sorted[1]!;
    const expectedP95 = sorted[1]! + 0.9 * (sorted[2]! - sorted[1]!);

    const terminal = result.yearlySeries[1]!;
    expect(terminal.realP5).toBeCloseTo(expectedP5, 6);
    expect(terminal.realP50).toBeCloseTo(expectedP50, 6);
    expect(terminal.realP95).toBeCloseTo(expectedP95, 6);
    expect(result.terminalRealMedian).toBeCloseTo(expectedP50, 6);
  });

  it('matches hand-derived annuity-due compounding and weighted-average PMC tax for pure DCA under zero volatility', () => {
    const input: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      initialLumpSumEur: 0,
      monthlyContributionEur: 1_000,
      indexContributionsToInflation: false,
      timeHorizonYears: 2,
      numPaths: 10,
      stocksExpectedReturn: 0.1,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.1,
      bondsVolatility: 0,
      inflationRate: 0.02,
    };

    const result = runSimulation(input);

    // Year 0 starts at 0 EUR for pure DCA
    expect(result.yearlySeries[0]).toEqual({
      year: 0,
      realP2_5: 0,
      realP5: 0,
      realP50: 0,
      realP95: 0,
      realP97_5: 0,
      nominalP50: 0,
    });

    // Independent analytical derivation for 24 beginning-of-month deposits of 1,000 EUR
    // Equal asset returns => zero drift => exact 60/40 deposits every month, taxed at 26% Stocks / 12.5% Bonds
    const months = 24;
    const monthlyFactor = 1.1 ** (1 / 12);
    let stocksGross = 0;
    let bondsGross = 0;
    for (let m = 0; m < months; m += 1) {
      stocksGross += 600 * monthlyFactor ** (months - m);
      bondsGross += 400 * monthlyFactor ** (months - m);
    }
    const stocksCostBasis = months * 600;
    const bondsCostBasis = months * 400;
    const expectedNominal =
      stocksGross -
      (stocksGross - stocksCostBasis) * 0.26 +
      bondsGross -
      (bondsGross - bondsCostBasis) * 0.125;
    const expectedReal = expectedNominal / 1.02 ** 2;

    expect(result.terminalNominalMedian).toBeCloseTo(expectedNominal, 4);
    expect(result.terminalRealMedian).toBeCloseTo(expectedReal, 4);
  });

  it('scales monthly deposits by monthly CPI when indexContributionsToInflation is enabled', () => {
    const zeroReturnBase: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.5,
      initialLumpSumEur: 0,
      monthlyContributionEur: 1_000,
      timeHorizonYears: 3,
      numPaths: 10,
      stocksExpectedReturn: 0,
      stocksVolatility: 0,
      bondsExpectedReturn: 0,
      bondsVolatility: 0,
      inflationRate: 0.04,
    };

    const fixedDca = runSimulation({ ...zeroReturnBase, indexContributionsToInflation: false });
    const indexedDca = runSimulation({ ...zeroReturnBase, indexContributionsToInflation: true });

    // With r = 0, vol = 0, no capital gains tax is owed; exact nominal sum of indexed deposits is
    // sum_{m=0..35} 1000 * (1.04)^(m/12)
    const monthlyCpi = 1.04 ** (1 / 12);
    let expectedIndexedNominal = 0;
    for (let m = 0; m < 36; m += 1) {
      expectedIndexedNominal += 1_000 * monthlyCpi ** m;
    }
    const expectedIndexedReal = expectedIndexedNominal / 1.04 ** 3;

    expect(fixedDca.terminalNominalMedian).toBeCloseTo(36_000, 4);
    expect(indexedDca.terminalNominalMedian).toBeCloseTo(expectedIndexedNominal, 4);
    expect(indexedDca.terminalRealMedian).toBeCloseTo(expectedIndexedReal, 4);
    expect(indexedDca.terminalRealMedian).toBeGreaterThan(fixedDca.terminalRealMedian);
  });

  it('scales linearly when both Lump Sum and Monthly Contribution double and returns 0 EUR for all-zero capital', () => {
    const base = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 50_000,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      numPaths: 100,
      timeHorizonYears: 5,
    });
    const doubled = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 1_000,
      indexContributionsToInflation: true,
      numPaths: 100,
      timeHorizonYears: 5,
    });

    expect(doubled.terminalRealMedian).toBeCloseTo(base.terminalRealMedian * 2, 4);
    expect(doubled.terminalNominalMedian).toBeCloseTo(base.terminalNominalMedian * 2, 4);

    const empty = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 0,
      monthlyContributionEur: 0,
      numPaths: 10,
      timeHorizonYears: 3,
    });
    expect(empty.terminalRealMedian).toBe(0);
    expect(empty.terminalNominalMedian).toBe(0);
    expect(empty.analytics.realIrrMedian).toBe(0);
    expect(empty.analytics.realTwrCagrMedian).toBe(0);
    expect(empty.analytics.nominalTwrCagrMedian).toBe(0);
    expect(empty.analytics.terminalWealthVariance).toBe(0);
    expect(empty.analytics.maxDrawdownMedian).toBe(0);
    expect(empty.analytics.unrecoveredPathsPct).toBe(0);
  });

  it('computes exact Real IRR, TWR, Portfolio Variance, and drawdown/recovery invariants', () => {
    // 1) Zero-tax, zero-volatility Lump Sum => Real IRR === Real TWR CAGR === (1+r)/(1+i) - 1, 0 drawdown, 0 variance
    const zeroTaxPositive = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 0,
      timeHorizonYears: 5,
      numPaths: 20,
      stocksExpectedReturn: 0.08,
      stocksVolatility: 0,
      inflationRate: 0.02,
      stocksTaxRate: 0,
    });
    const expectedRealCagr = 1.08 / 1.02 - 1;
    expect(zeroTaxPositive.analytics.nominalTwrCagrMedian).toBeCloseTo(0.08, 6);
    expect(zeroTaxPositive.analytics.realTwrCagrMedian).toBeCloseTo(expectedRealCagr, 6);
    expect(zeroTaxPositive.analytics.realIrrMedian).toBeCloseTo(expectedRealCagr, 5);
    expect(zeroTaxPositive.analytics.terminalWealthVariance).toBeCloseTo(0, 6);
    expect(zeroTaxPositive.analytics.maxDrawdownMedian).toBe(0);
    expect(zeroTaxPositive.analytics.timeToRecoveryMedianYears).toBe(0);
    expect(zeroTaxPositive.analytics.timeToRecoveryConditionalMeanYears).toBe(0);
    expect(zeroTaxPositive.analytics.unrecoveredPathsPct).toBe(0);

    // 2) Monotonically declining path => exact 3-year real drop from 1.0, 100% unrecovered, Infinity median recovery, null conditional mean
    const declining = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 100_000,
      timeHorizonYears: 3,
      numPaths: 10,
      stocksExpectedReturn: -0.1,
      stocksVolatility: 0,
      inflationRate: 0.02,
    });
    const expectedDeclineDrawdown = 1 - (0.9 / 1.02) ** 3;
    expect(declining.analytics.unrecoveredPathsPct).toBe(100);
    expect(declining.analytics.timeToRecoveryMedianYears).toBe(Number.POSITIVE_INFINITY);
    expect(declining.analytics.timeToRecoveryConditionalMeanYears).toBeNull();
    expect(declining.analytics.maxDrawdownMedian).toBeCloseTo(expectedDeclineDrawdown, 6);

    // 3) Blended 60/40 Stocks/Bonds + fixed nominal DCA under positive inflation:
    //    verifies Stocks+Bonds TWR weighting, sub-euro startGross, and exact deflated Real IRR
    const blendedDca = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      initialLumpSumEur: 10_000,
      monthlyContributionEur: 1_000,
      indexContributionsToInflation: false,
      timeHorizonYears: 2,
      numPaths: 5,
      stocksExpectedReturn: 0.1,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.04,
      bondsVolatility: 0,
      inflationRate: 0.04,
      stocksTaxRate: 0,
      bondsTaxRate: 0,
    });
    // Exact analytical check: with rS = 10%, rB = 4%, zero tax, Real IRR must lie strictly between real bonds and real stocks return
    const realBondsReturn = 1.04 / 1.04 - 1; // 0%
    const realStocksReturn = 1.1 / 1.04 - 1; // ~5.769%
    expect(blendedDca.analytics.nominalTwrCagrMedian).toBeGreaterThan(0.06);
    expect(blendedDca.analytics.nominalTwrCagrMedian).toBeLessThan(0.09);
    expect(blendedDca.analytics.realTwrCagrMedian).toBeGreaterThan(realBondsReturn + 0.02);
    expect(blendedDca.analytics.realTwrCagrMedian).toBeLessThan(realStocksReturn);
    expect(blendedDca.analytics.realIrrMedian).toBeGreaterThan(realBondsReturn + 0.02);
    expect(blendedDca.analytics.realIrrMedian).toBeLessThan(realStocksReturn);

    // Sub-euro Lump Sum verifies startGross > 0 threshold (not > 1)
    const subEuro = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 0.5,
      monthlyContributionEur: 0,
      timeHorizonYears: 1,
      numPaths: 2,
      stocksExpectedReturn: 0.1,
      stocksVolatility: 0,
      inflationRate: 0,
      stocksTaxRate: 0,
    });
    expect(subEuro.analytics.nominalTwrCagrMedian).toBeCloseTo(0.1, 6);

    // 4) For 100% Stocks, adding DCA leaves TWR and drawdown/recovery invariant while changing Real IRR
    const stocksLump = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 0,
      timeHorizonYears: 10,
      numPaths: 100,
    });
    const stocksWithDca = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 1,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 1_000,
      timeHorizonYears: 10,
      numPaths: 100,
    });
    expect(stocksWithDca.analytics.realTwrCagrMedian).toBeCloseTo(
      stocksLump.analytics.realTwrCagrMedian,
      10,
    );
    expect(stocksWithDca.analytics.nominalTwrCagrMedian).toBeCloseTo(
      stocksLump.analytics.nominalTwrCagrMedian,
      10,
    );
    expect(stocksWithDca.analytics.maxDrawdownMedian).toBeCloseTo(
      stocksLump.analytics.maxDrawdownMedian,
      10,
    );
    expect(stocksWithDca.analytics.unrecoveredPathsPct).toBe(
      stocksLump.analytics.unrecoveredPathsPct,
    );
    expect(stocksWithDca.analytics.realIrrMedian).not.toBeCloseTo(
      stocksLump.analytics.realIrrMedian,
      4,
    );
    expect(stocksLump.analytics.portfolioVariance).toBeCloseTo(0.16 * 0.16, 10);
    expect(stocksLump.analytics.terminalWealthVariance).toBeGreaterThan(0);
  });

  it('applies Cash-Flow-First Rebalancing, reflects realised rebalancing tax in TWR, and preserves degree-1 scaling', () => {
    // 1) Pure DCA with mild drift: cash-flow-first routing keeps portfolio at target so Buy-and-Hold === Annual === Monthly
    const pureDcaBase: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      initialLumpSumEur: 0,
      monthlyContributionEur: 1_000,
      timeHorizonYears: 3,
      numPaths: 5,
      stocksExpectedReturn: 0.12,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.04,
      bondsVolatility: 0,
      inflationRate: 0.02,
    };
    const dcaBuyHold = runSimulation({ ...pureDcaBase, rebalanceSchedule: 'buy-and-hold' });
    const dcaAnnual = runSimulation({ ...pureDcaBase, rebalanceSchedule: 'annual' });
    const dcaMonthly = runSimulation({ ...pureDcaBase, rebalanceSchedule: 'monthly' });
    expect(dcaAnnual.terminalRealMedian).toBeCloseTo(dcaBuyHold.terminalRealMedian, 6);
    expect(dcaMonthly.terminalRealMedian).toBeCloseTo(dcaBuyHold.terminalRealMedian, 6);

    // 2) Lump Sum with diverging returns: Annual/Monthly realise rebalancing tax, reducing TWR vs zero-tax Annual
    const lumpDiverging: SimulationInput = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 0,
      timeHorizonYears: 10,
      numPaths: 5,
      stocksExpectedReturn: 0.12,
      stocksVolatility: 0,
      bondsExpectedReturn: 0.02,
      bondsVolatility: 0,
      inflationRate: 0.02,
    };
    const lumpBuyHold = runSimulation({ ...lumpDiverging, rebalanceSchedule: 'buy-and-hold' });
    const lumpAnnualTaxed = runSimulation({ ...lumpDiverging, rebalanceSchedule: 'annual' });
    const lumpAnnualUntaxed = runSimulation({
      ...lumpDiverging,
      rebalanceSchedule: 'annual',
      stocksTaxRate: 0,
      bondsTaxRate: 0,
    });
    const lumpMonthlyTaxed = runSimulation({ ...lumpDiverging, rebalanceSchedule: 'monthly' });

    expect(lumpAnnualTaxed.terminalRealMedian).toBeLessThan(lumpBuyHold.terminalRealMedian);
    expect(lumpAnnualTaxed.analytics.realTwrCagrMedian).toBeLessThan(
      lumpAnnualUntaxed.analytics.realTwrCagrMedian,
    );
    expect(lumpMonthlyTaxed.terminalRealMedian).not.toBeCloseTo(
      lumpAnnualTaxed.terminalRealMedian,
      2,
    );

    // 3) Linear degree-1 scaling holds even with scheduled taxable rebalancing
    const rebalancedBase = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 50_000,
      monthlyContributionEur: 500,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    const rebalancedDoubled = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 1_000,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    expect(rebalancedDoubled.terminalRealMedian).toBeCloseTo(
      rebalancedBase.terminalRealMedian * 2,
      4,
    );
  });

  it('integrates variance-matched Fat-Tailed (Student-t) presets with zero-vol invariance, preserved portfolio variance, thicker tails, and degree-1 scaling', () => {
    expect(DEFAULT_SIMULATION_INPUT.returnModel).toBe('gbm');

    // 1) Zero-volatility invariance: Student-t shocks only scale diffusion, never drift
    const zeroVolBase = {
      ...DEFAULT_SIMULATION_INPUT,
      stocksVolatility: 0,
      bondsVolatility: 0,
      numPaths: 5,
      timeHorizonYears: 10,
    };
    const zeroVolGbm = runSimulation({ ...zeroVolBase, returnModel: 'gbm' });
    for (const preset of ['student-t-mild', 'student-t-moderate', 'student-t-severe'] as const) {
      const zeroVolT = runSimulation({ ...zeroVolBase, returnModel: preset });
      expect(zeroVolT.terminalRealMedian).toBeCloseTo(zeroVolGbm.terminalRealMedian, 8);
      expect(zeroVolT.analytics.realTwrCagrMedian).toBeCloseTo(
        zeroVolGbm.analytics.realTwrCagrMedian,
        8,
      );
    }

    // 2) Deterministic reproducibility, preserved theoretical Portfolio Variance, and thicker tail risk under Severe vs GBM
    const mcBase = {
      ...DEFAULT_SIMULATION_INPUT,
      targetStocksWeight: 0.6,
      assetCorrelation: 0.0,
      numPaths: 2_000,
      timeHorizonYears: 15,
      seed: 777,
    };
    const gbm = runSimulation({ ...mcBase, returnModel: 'gbm' });
    const mild = runSimulation({ ...mcBase, returnModel: 'student-t-mild' });
    const moderate = runSimulation({ ...mcBase, returnModel: 'student-t-moderate' });
    const severeA = runSimulation({ ...mcBase, returnModel: 'student-t-severe' });
    const severeB = runSimulation({ ...mcBase, returnModel: 'student-t-severe' });

    expect(severeA).toEqual(severeB);
    expect(mild.analytics.portfolioVariance).toBe(gbm.analytics.portfolioVariance);
    expect(moderate.analytics.portfolioVariance).toBe(gbm.analytics.portfolioVariance);
    expect(severeA.analytics.portfolioVariance).toBe(gbm.analytics.portfolioVariance);

    for (const res of [mild, moderate, severeA]) {
      expect(Number.isFinite(res.terminalRealMedian)).toBe(true);
      expect(res.terminalRealMedian).toBeGreaterThan(0);
      expect(Number.isFinite(res.analytics.terminalWealthVariance)).toBe(true);
    }

    // Heavier common-gamma tails increase terminal wealth dispersion while remaining finite and distinct from GBM
    expect(severeA.terminalRealMedian).not.toBeCloseTo(gbm.terminalRealMedian, 0);
    expect(severeA.analytics.terminalWealthVariance).toBeGreaterThan(
      gbm.analytics.terminalWealthVariance,
    );

    // 3) Exact injected-PRNG check confirms simulateSinglePath applies common-gamma Student-t shocks to both assets
    const singleMonthUniforms = [0.25];
    const singleMonthNormals: readonly (readonly [number, number])[] = [
      [-1.0, 0.5],
      [0.5, 0.0],
    ];
    let uIdx = 0;
    let nIdx = 0;
    const repeatingPrng = {
      nextUniform: () => singleMonthUniforms[uIdx++ % singleMonthUniforms.length]!,
      nextStandardNormalPair: () => singleMonthNormals[nIdx++ % singleMonthNormals.length]!,
    };
    const exactTInput = {
      ...DEFAULT_SIMULATION_INPUT,
      returnModel: 'student-t-severe' as const,
      targetStocksWeight: 0.5,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 0,
      timeHorizonYears: 1,
      numPaths: 1,
      stocksExpectedReturn: 0.08,
      stocksVolatility: 0.2,
      bondsExpectedReturn: 0.04,
      bondsVolatility: 0.1,
      assetCorrelation: 0.5,
      inflationRate: 0,
      stocksTaxRate: 0,
      bondsTaxRate: 0,
    };
    const exactTResult = runSimulation(exactTInput, repeatingPrng);
    const chi3 = -2 * Math.log(0.25) + 0.5 * 0.5;
    const tScale = Math.sqrt((3 - 2) / chi3);
    const sShock = -1.0 * tScale;
    const bShock = (0.5 * -1.0 + Math.sqrt(0.75) * 0.5) * tScale;
    const sMonthly = Math.exp(
      (Math.log(1.08) - 0.5 * 0.2 * 0.2) / 12 + (0.2 / Math.sqrt(12)) * sShock,
    );
    const bMonthly = Math.exp(
      (Math.log(1.04) - 0.5 * 0.1 * 0.1) / 12 + (0.1 / Math.sqrt(12)) * bShock,
    );
    const expectedTerminal = 50_000 * sMonthly ** 12 + 50_000 * bMonthly ** 12;
    expect(exactTResult.terminalRealMedian).toBeCloseTo(expectedTerminal, 6);

    // 4) Linear degree-1 wealth scaling holds under Fat-Tailed (Student-t) + DCA + Annual rebalancing
    const fatBase = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      returnModel: 'student-t-severe',
      initialLumpSumEur: 50_000,
      monthlyContributionEur: 500,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    const fatDoubled = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      returnModel: 'student-t-severe',
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 1_000,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    expect(fatDoubled.terminalRealMedian).toBeCloseTo(fatBase.terminalRealMedian * 2, 4);
  });

  it('integrates Stochastic Fat-Tailed Inflation into per-path CPI, preserving nominal invariants, zero-vol collapse, dispersion monotonicity, and degree-1 scaling', () => {
    expect(DEFAULT_SIMULATION_INPUT.inflationModel).toBe('constant');
    expect(DEFAULT_SIMULATION_INPUT.inflationVolatility).toBe(0.015);

    // 1) Under deterministic zero-vol assets, stochastic inflation leaves nominal wealth & nominal TWR exact while creating real dispersion
    const detAssetsBase = {
      ...DEFAULT_SIMULATION_INPUT,
      stocksVolatility: 0,
      bondsVolatility: 0,
      monthlyContributionEur: 0,
      numPaths: 300,
      timeHorizonYears: 10,
      seed: 123,
    };
    const constInf = runSimulation({ ...detAssetsBase, inflationModel: 'constant' });
    const zeroVolStochInf = runSimulation({
      ...detAssetsBase,
      inflationModel: 'stochastic-t',
      inflationVolatility: 0,
    });
    const lowVolStochInf = runSimulation({
      ...detAssetsBase,
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.01,
    });
    const highVolStochInfA = runSimulation({
      ...detAssetsBase,
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.03,
    });
    const highVolStochInfB = runSimulation({
      ...detAssetsBase,
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.03,
    });

    expect(highVolStochInfA).toEqual(highVolStochInfB);
    expect(zeroVolStochInf.terminalRealMedian).toBeCloseTo(constInf.terminalRealMedian, 6);
    expect(zeroVolStochInf.analytics.terminalWealthVariance).toBeCloseTo(0, 6);

    expect(highVolStochInfA.terminalNominalMedian).toBeCloseTo(constInf.terminalNominalMedian, 6);
    expect(highVolStochInfA.analytics.nominalTwrCagrMedian).toBeCloseTo(
      constInf.analytics.nominalTwrCagrMedian,
      8,
    );
    expect(lowVolStochInf.analytics.terminalWealthVariance).toBeGreaterThan(0);
    expect(highVolStochInfA.analytics.terminalWealthVariance).toBeGreaterThan(
      lowVolStochInf.analytics.terminalWealthVariance,
    );
    const highTerminal = highVolStochInfA.yearlySeries[highVolStochInfA.yearlySeries.length - 1]!;
    expect(highTerminal.realP95).toBeGreaterThan(highTerminal.realP5);

    // 2) Inflation-indexed DCA feeds stochastic per-path CPI into nominal deposits
    const indexedConst = runSimulation({
      ...detAssetsBase,
      initialLumpSumEur: 0,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      inflationModel: 'constant',
    });
    const indexedStoch = runSimulation({
      ...detAssetsBase,
      initialLumpSumEur: 0,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.03,
    });
    expect(indexedStoch.terminalNominalMedian).not.toBeCloseTo(
      indexedConst.terminalNominalMedian,
      0,
    );
    expect(indexedStoch.terminalRealMedian).toBeGreaterThan(0);

    // 3) Linear degree-1 scaling holds with Stochastic Fat-Tailed Inflation + Student-t returns + DCA + Annual rebalancing
    const fullBase = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      returnModel: 'student-t-moderate',
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.02,
      initialLumpSumEur: 50_000,
      monthlyContributionEur: 500,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    const fullDoubled = runSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      returnModel: 'student-t-moderate',
      inflationModel: 'stochastic-t',
      inflationVolatility: 0.02,
      initialLumpSumEur: 100_000,
      monthlyContributionEur: 1_000,
      indexContributionsToInflation: true,
      rebalanceSchedule: 'annual',
      numPaths: 50,
      timeHorizonYears: 5,
    });
    expect(fullDoubled.terminalRealMedian).toBeCloseTo(fullBase.terminalRealMedian * 2, 4);
  });
});
