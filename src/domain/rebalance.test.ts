import { describe, expect, it } from 'vitest';
import {
  GOVERNMENT_BONDS_TAX_RATE,
  STOCKS_TAX_RATE,
  buyHolding,
  createHolding,
} from './tax';
import {
  rebalanceHoldings,
  routeCashFlowFirstDeposit,
  shouldRebalanceAtMonth,
} from './rebalance';

describe('Cash-Flow-First Rebalancing primitives', () => {
  describe('routeCashFlowFirstDeposit', () => {
    it('splits deposits by Target Allocation on an empty portfolio and corrects mild drift to exact target', () => {
      const emptyStocks = createHolding(STOCKS_TAX_RATE);
      const emptyBonds = createHolding(GOVERNMENT_BONDS_TAX_RATE);

      const initial = routeCashFlowFirstDeposit(emptyStocks, emptyBonds, 1_000, 0.6, 1, 1);
      expect(initial.stocksHolding.units).toBeCloseTo(600, 6);
      expect(initial.bondsHolding.units).toBeCloseTo(400, 6);

      // Mild drift: Stocks grew to 620, Bonds fell to 380; new 1,000 EUR deposit => total 2,000 => target 1,200 / 800
      // Shortfall: 580 into Stocks, 420 into Bonds
      const drifted = routeCashFlowFirstDeposit(
        initial.stocksHolding,
        initial.bondsHolding,
        1_000,
        0.6,
        620 / 600,
        380 / 400,
      );
      expect(drifted.stocksHolding.units * (620 / 600)).toBeCloseTo(1_200, 6);
      expect(drifted.bondsHolding.units * (380 / 400)).toBeCloseTo(800, 6);
    });

    it('directs 100% of deposit to the underweight Asset Class when drift exceeds the deposit', () => {
      // Stocks = 900, Bonds = 100, deposit = 100, target Stocks = 60% (660) => 100% into Bonds
      const stocks = buyHolding(createHolding(STOCKS_TAX_RATE), 900, 1);
      const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 100, 1);
      const toBonds = routeCashFlowFirstDeposit(stocks, bonds, 100, 0.6, 1, 1);
      expect(toBonds.stocksHolding.units).toBeCloseTo(900, 6);
      expect(toBonds.bondsHolding.units).toBeCloseTo(200, 6);

      // Opposite: Stocks = 100, Bonds = 900, deposit = 100, target Stocks = 60% (660) => 100% into Stocks
      const lowStocks = buyHolding(createHolding(STOCKS_TAX_RATE), 100, 1);
      const highBonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 900, 1);
      const toStocks = routeCashFlowFirstDeposit(lowStocks, highBonds, 100, 0.6, 1, 1);
      expect(toStocks.stocksHolding.units).toBeCloseTo(200, 6);
      expect(toStocks.bondsHolding.units).toBeCloseTo(900, 6);

      // Zero deposit is a no-op
      const noOp = routeCashFlowFirstDeposit(stocks, bonds, 0, 0.6, 1, 1);
      expect(noOp.stocksHolding).toEqual(stocks);
      expect(noOp.bondsHolding).toEqual(bonds);
    });
  });

  describe('rebalanceHoldings', () => {
    it('solves exact post-tax rebalancing sale for overweight profitable Stocks (26% tax) keeping PMC unchanged', () => {
      // Stocks: 50,000 units bought at 1.0 (PMC = 1.0), now price = 2.0 => gross 100,000, alpha = 0.26 * 0.5 = 0.13
      // Bonds: 25,000 units at 2.0 => gross 50,000. Target Stocks = 60%.
      // Exact gross sale X = (100,000 - 0.6 * 150,000) / (1 - 0.6 * 0.13) = 10,000 / 0.922
      const stocks = buyHolding(createHolding(STOCKS_TAX_RATE), 50_000, 1);
      const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 50_000, 2);

      const expectedSale = 10_000 / (1 - 0.6 * 0.13);
      const expectedTax = expectedSale * 0.13;

      const rebalanced = rebalanceHoldings(stocks, bonds, 0.6, 2, 2);
      const newStocksVal = rebalanced.stocksHolding.units * 2;
      const newBondsVal = rebalanced.bondsHolding.units * 2;

      expect(rebalanced.realizedTaxEur).toBeCloseTo(expectedTax, 6);
      expect(newStocksVal / (newStocksVal + newBondsVal)).toBeCloseTo(0.6, 10);
      expect(rebalanced.stocksHolding.pmc).toBeCloseTo(1, 10);
    });

    it('solves exact post-tax rebalancing sale for overweight profitable Bonds (12.5% tax) and sub-euro drifts', () => {
      // Stocks: 20,000 units at 2.0 (gross 40,000); Bonds: 50,000 units bought at 1.0 (PMC = 1.0), now price = 2.0 (gross 100,000) => alpha = 0.125 * 0.5 = 0.0625
      // Target Bonds = 40% (targetStocksWeight = 0.6)
      // Excess Bonds = 100,000 - 0.4 * 140,000 = 44,000; X = 44,000 / (1 - 0.4 * 0.0625)
      const stocks = buyHolding(createHolding(STOCKS_TAX_RATE), 40_000, 2);
      const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 50_000, 1);

      const expectedSale = 44_000 / (1 - 0.4 * 0.0625);
      const expectedTax = expectedSale * 0.0625;

      const rebalanced = rebalanceHoldings(stocks, bonds, 0.6, 2, 2);
      const newStocksVal = rebalanced.stocksHolding.units * 2;
      const newBondsVal = rebalanced.bondsHolding.units * 2;

      expect(rebalanced.realizedTaxEur).toBeCloseTo(expectedTax, 6);
      expect(newStocksVal / (newStocksVal + newBondsVal)).toBeCloseTo(0.6, 10);
      expect(rebalanced.bondsHolding.pmc).toBeCloseTo(1, 10);

      // Sub-euro positive and negative drift still triggers exact rebalancing
      const tinyOverStocks = rebalanceHoldings(
        buyHolding(createHolding(STOCKS_TAX_RATE), 60.5, 1),
        buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 39.5, 1),
        0.6,
        1,
        1,
      );
      expect(tinyOverStocks.stocksHolding.units).toBeCloseTo(60, 6);

      const tinyUnderStocks = rebalanceHoldings(
        buyHolding(createHolding(STOCKS_TAX_RATE), 59.5, 1),
        buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 40.5, 1),
        0.6,
        1,
        1,
      );
      expect(tinyUnderStocks.stocksHolding.units).toBeCloseTo(60, 6);
    });

    it('incurs zero tax when selling an overweight asset at a loss and resets PMC on full exit', () => {
      // Stocks bought at 2.0 (PMC = 2.0), now at 1.0 (at a loss, value 80,000); Bonds at 20,000 => target 60% Stocks
      const losingStocks = buyHolding(createHolding(STOCKS_TAX_RATE), 160_000, 2);
      const bonds = buyHolding(createHolding(GOVERNMENT_BONDS_TAX_RATE), 20_000, 1);

      const rebalanced = rebalanceHoldings(losingStocks, bonds, 0.6, 1, 1);
      expect(rebalanced.realizedTaxEur).toBe(0);
      expect(rebalanced.stocksHolding.units).toBeCloseTo(60_000, 6);
      expect(rebalanced.bondsHolding.units).toBeCloseTo(40_000, 6);
      expect(rebalanced.stocksHolding.pmc).toBeCloseTo(2, 6);

      // Full exit to 0% Stocks resets Stocks PMC to 0
      const allBonds = rebalanceHoldings(losingStocks, bonds, 0, 1, 1);
      expect(allBonds.realizedTaxEur).toBe(0);
      expect(allBonds.stocksHolding).toEqual({ units: 0, pmc: 0, taxRate: STOCKS_TAX_RATE });
      expect(allBonds.bondsHolding.units).toBeCloseTo(100_000, 6);

      // Empty portfolio or already-balanced portfolio is a no-op
      const empty = rebalanceHoldings(
        createHolding(STOCKS_TAX_RATE),
        createHolding(GOVERNMENT_BONDS_TAX_RATE),
        0.6,
        1,
        1,
      );
      expect(empty.realizedTaxEur).toBe(0);

      const alreadyBalanced = rebalanceHoldings(
        rebalanced.stocksHolding,
        rebalanced.bondsHolding,
        0.6,
        1,
        1,
      );
      expect(alreadyBalanced.realizedTaxEur).toBe(0);
    });
  });

  describe('shouldRebalanceAtMonth', () => {
    it('fires on the exact anniversary/monthly indices matching buy-and-hold, annual, and monthly schedules', () => {
      for (let monthIndex = 0; monthIndex < 25; monthIndex += 1) {
        expect(shouldRebalanceAtMonth('buy-and-hold', monthIndex)).toBe(false);
        expect(shouldRebalanceAtMonth('monthly', monthIndex)).toBe(monthIndex > 0);
        expect(shouldRebalanceAtMonth('annual', monthIndex)).toBe(
          monthIndex > 0 && monthIndex % 12 === 0,
        );
      }
    });

    it('triggers one-time Period-Boundary Rebalance under buy-and-hold only when enabled and month > 0', () => {
      expect(shouldRebalanceAtMonth('buy-and-hold', 0, true, true)).toBe(false);
      expect(shouldRebalanceAtMonth('buy-and-hold', 12, true, true)).toBe(true);
      expect(shouldRebalanceAtMonth('buy-and-hold', 12, true, false)).toBe(false);
      expect(shouldRebalanceAtMonth('buy-and-hold', 12, false, true)).toBe(false);
      expect(shouldRebalanceAtMonth('annual', 12, true, false)).toBe(true);
      expect(shouldRebalanceAtMonth('monthly', 12, true, false)).toBe(true);
    });
  });
});
