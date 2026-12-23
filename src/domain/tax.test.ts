import { describe, expect, it } from 'vitest';
import {
  GOVERNMENT_BONDS_TAX_RATE,
  STOCKS_TAX_RATE,
  buyHolding,
  calculateHypotheticalLiquidation,
  calculatePortfolioNetLiquidatableWealth,
  createHolding,
} from './tax';

describe('Italian UCITS ETF tax and PMC ledger', () => {
  it('taxes profitable Stocks at 26% and Government Bonds at 12.5% without mutating holdings', () => {
    const stocks = buyHolding(createHolding(STOCKS_TAX_RATE), 100_000, 1);
    const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 100_000, 1);

    // Stocks +50% => gross 150,000, gain 50,000, tax 13,000, net 137,000
    const stocksLiq = calculateHypotheticalLiquidation(stocks, 1.5);
    expect(stocksLiq.grossEur).toBeCloseTo(150_000, 6);
    expect(stocksLiq.realizedGainEur).toBeCloseTo(50_000, 6);
    expect(stocksLiq.taxEur).toBeCloseTo(13_000, 6);
    expect(stocksLiq.netEur).toBeCloseTo(137_000, 6);

    // Bonds +20% => gross 120,000, gain 20,000, tax 2,500, net 117,500
    const bondsLiq = calculateHypotheticalLiquidation(bonds, 1.2);
    expect(bondsLiq.grossEur).toBeCloseTo(120_000, 6);
    expect(bondsLiq.realizedGainEur).toBeCloseTo(20_000, 6);
    expect(bondsLiq.taxEur).toBeCloseTo(2_500, 6);
    expect(bondsLiq.netEur).toBeCloseTo(117_500, 6);

    // Hypothetical liquidation must not mutate units or PMC
    expect(stocks.units).toBe(100_000);
    expect(stocks.pmc).toBe(1);
    expect(bonds.units).toBe(100_000);
    expect(bonds.pmc).toBe(1);
  });

  it('incurs zero tax on losses and never offsets losses in one asset class against gains in the other', () => {
    const stocks = buyHolding(createHolding(STOCKS_TAX_RATE), 100_000, 1);
    const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 100_000, 1);

    // Stocks lose 20,000 (gross 80,000, tax 0, net 80,000)
    // Bonds gain 20,000 (gross 120,000, tax 2,500, net 117,500)
    // Portfolio total gross is unchanged at 200,000, yet Italian ETF tax is still 2,500 => net 197,500
    const lossLiq = calculateHypotheticalLiquidation(stocks, 0.8);
    expect(lossLiq.realizedGainEur).toBe(0);
    expect(lossLiq.taxEur).toBe(0);
    expect(lossLiq.netEur).toBeCloseTo(80_000, 6);

    const wipeoutLiq = calculateHypotheticalLiquidation(stocks, 0);
    expect(wipeoutLiq).toEqual({ grossEur: 0, realizedGainEur: 0, taxEur: 0, netEur: 0 });

    const portfolioNet = calculatePortfolioNetLiquidatableWealth(stocks, 0.8, bonds, 1.2);
    expect(portfolioNet).toBeCloseTo(197_500, 6);

    // Symmetric check: Stocks gain 20,000 (tax 5,200, net 114,800) + Bonds lose 20,000 (tax 0, net 80,000)
    const symmetricNet = calculatePortfolioNetLiquidatableWealth(stocks, 1.2, bonds, 0.8);
    expect(symmetricNet).toBeCloseTo(194_800, 6);
  });

  it('updates PMC by weighted average across multiple buys and handles zero-EUR buys', () => {
    const empty = createHolding(STOCKS_TAX_RATE);
    const stillEmpty = buyHolding(empty, 0, 100);
    expect(stillEmpty).toEqual({ units: 0, pmc: 0, taxRate: STOCKS_TAX_RATE });

    // Buy 100 units at 100 EUR (10,000 EUR), then 50 units at 200 EUR (10,000 EUR)
    // Total units = 150, total cost = 20,000 => PMC = 20,000 / 150 = 133.333333...
    const afterFirst = buyHolding(empty, 10_000, 100);
    const afterSecond = buyHolding(afterFirst, 10_000, 200);
    expect(afterSecond.units).toBeCloseTo(150, 6);
    expect(afterSecond.pmc).toBeCloseTo(20_000 / 150, 6);

    // Liquidate at 200 EUR => gross 30,000, cost 20,000, gain 10,000, tax 2,600, net 27,400
    const liq = calculateHypotheticalLiquidation(afterSecond, 200);
    expect(liq.grossEur).toBeCloseTo(30_000, 6);
    expect(liq.realizedGainEur).toBeCloseTo(10_000, 6);
    expect(liq.taxEur).toBeCloseTo(2_600, 6);
    expect(liq.netEur).toBeCloseTo(27_400, 6);
  });

  it('rejects negative buy amounts or non-positive buy prices', () => {
    const holding = createHolding(STOCKS_TAX_RATE);
    expect(() => buyHolding(holding, -1, 1)).toThrow();
    expect(() => buyHolding(holding, 100, 0)).toThrow();
    expect(() => buyHolding(holding, 100, -5)).toThrow();
    expect(() => calculateHypotheticalLiquidation(holding, -1)).toThrow();
  });
});
