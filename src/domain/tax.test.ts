import { describe, expect, it } from 'vitest';
import {
  BONDS_TAX_RATES,
  CORPORATE_BONDS_TAX_RATE,
  GOVERNMENT_BONDS_TAX_RATE,
  STOCKS_TAX_RATE,
  buyHolding,
  calculateHypotheticalLiquidation,
  calculatePortfolioNetLiquidatableWealth,
  createHolding,
  sellHolding,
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
    expect(() => sellHolding(holding, -1, 1)).toThrow();
    expect(() => sellHolding(holding, 100, 0)).toThrow();
    expect(() => sellHolding(holding, 100, -2)).toThrow();
  });

  it('realises capital gains tax on partial sales while keeping PMC unchanged', () => {
    // Buy 100 units at 100 EUR (10,000 EUR), then 100 units at 200 EUR (20,000 EUR) => 200 units, PMC = 150
    const afterFirst = buyHolding(createHolding(STOCKS_TAX_RATE), 10_000, 100);
    const holding = buyHolding(afterFirst, 20_000, 200);
    expect(holding.pmc).toBeCloseTo(150, 6);

    // Partial sale: sell 10,000 EUR gross at unitPrice = 250 => 40 units sold
    // Cost basis sold = 40 * 150 = 6,000 => gain = 4,000 => tax = 4,000 * 0.26 = 1,040 => net = 8,960
    // Remaining: 160 units with PMC STILL 150 (ADR 0001)
    const sale = sellHolding(holding, 10_000, 250);
    expect(sale.grossProceedsEur).toBeCloseTo(10_000, 6);
    expect(sale.realizedGainEur).toBeCloseTo(4_000, 6);
    expect(sale.taxEur).toBeCloseTo(1_040, 6);
    expect(sale.netProceedsEur).toBeCloseTo(8_960, 6);
    expect(sale.holding.units).toBeCloseTo(160, 6);
    expect(sale.holding.pmc).toBeCloseTo(150, 6);
    expect(sale.holding.taxRate).toBe(STOCKS_TAX_RATE);

    // Zero-EUR sale or empty holding sale is a no-op
    expect(sellHolding(holding, 0, 250)).toEqual({
      holding,
      grossProceedsEur: 0,
      realizedGainEur: 0,
      taxEur: 0,
      netProceedsEur: 0,
    });
    const empty = createHolding(GOVERNMENT_BONDS_TAX_RATE);
    expect(sellHolding(empty, 500, 10)).toEqual({
      holding: empty,
      grossProceedsEur: 0,
      realizedGainEur: 0,
      taxEur: 0,
      netProceedsEur: 0,
    });
  });

  it('incurs zero tax on realised losses and resets PMC to 0 on full liquidation', () => {
    const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 10_000, 100); // 100 units, PMC 100

    // Partial loss sale: 4,000 EUR at price 80 => 50 units sold, cost basis 5,000 => loss 1,000 => 0 tax, net 4,000, PMC stays 100
    const lossSale = sellHolding(bonds, 4_000, 80);
    expect(lossSale.realizedGainEur).toBe(0);
    expect(lossSale.taxEur).toBe(0);
    expect(lossSale.netProceedsEur).toBeCloseTo(4_000, 6);
    expect(lossSale.holding.units).toBeCloseTo(50, 6);
    expect(lossSale.holding.pmc).toBeCloseTo(100, 6);

    // Full exit (including requesting more than gross value) clamps to remaining 50 units and resets PMC to 0 (ADR 0001)
    // Price 120 => gross 6,000, cost basis 5,000, gain 1,000, tax 125 (12.5%), net 5,875
    const fullExit = sellHolding(lossSale.holding, 9_999, 120);
    expect(fullExit.grossProceedsEur).toBeCloseTo(6_000, 6);
    expect(fullExit.realizedGainEur).toBeCloseTo(1_000, 6);
    expect(fullExit.taxEur).toBeCloseTo(125, 6);
    expect(fullExit.netProceedsEur).toBeCloseTo(5_875, 6);
    expect(fullExit.holding).toEqual({
      units: 0,
      pmc: 0,
      taxRate: GOVERNMENT_BONDS_TAX_RATE,
    });
  });

  it('exposes corporate (26%) and government (12.5%) Bonds tax profiles', () => {
    expect(CORPORATE_BONDS_TAX_RATE).toBe(0.26);
    expect(BONDS_TAX_RATES).toEqual({
      government: GOVERNMENT_BONDS_TAX_RATE,
      corporate: CORPORATE_BONDS_TAX_RATE,
    });

    const corpBonds = buyHolding(createHolding(BONDS_TAX_RATES.corporate), 100_000, 1);
    const govBonds = buyHolding(createHolding(BONDS_TAX_RATES.government), 100_000, 1);
    const corpLiq = calculateHypotheticalLiquidation(corpBonds, 1.2);
    const govLiq = calculateHypotheticalLiquidation(govBonds, 1.2);

    expect(corpLiq.taxEur).toBeCloseTo(5_200, 6);
    expect(govLiq.taxEur).toBeCloseTo(2_500, 6);
    expect(corpLiq.netEur).toBeLessThan(govLiq.netEur);

    // Boundary check: exact 1e-12 unit holding stays non-zero on a 0-EUR sale (strict < epsilon)
    const boundaryHolding = { units: 1e-12, pmc: 100, taxRate: STOCKS_TAX_RATE };
    expect(sellHolding(boundaryHolding, 0, 100).holding.units).toBe(1e-12);
  });
});
