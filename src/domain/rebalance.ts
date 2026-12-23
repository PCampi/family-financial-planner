import { buyHolding, sellHolding, type UcitsEtfHolding } from './tax';

export type RebalanceSchedule = 'buy-and-hold' | 'annual' | 'monthly';

export interface HoldingsPair {
  readonly stocksHolding: UcitsEtfHolding;
  readonly bondsHolding: UcitsEtfHolding;
}

export interface RebalanceResult extends HoldingsPair {
  readonly realizedTaxEur: number;
}

export function shouldRebalanceAtMonth(
  schedule: RebalanceSchedule,
  monthIndex: number,
  isPeriodStart = false,
  rebalanceOnPeriodChange = false,
): boolean {
  if (monthIndex === 0) {
    return false;
  }
  if (schedule === 'monthly') {
    return true;
  }
  if (schedule === 'annual') {
    return monthIndex % 12 === 0;
  }
  return isPeriodStart && rebalanceOnPeriodChange;
}

export function routeCashFlowFirstDeposit(
  stocksHolding: UcitsEtfHolding,
  bondsHolding: UcitsEtfHolding,
  depositEur: number,
  targetStocksWeight: number,
  stocksPrice: number,
  bondsPrice: number,
): HoldingsPair {
  const stocksValue = stocksHolding.units * stocksPrice;
  const bondsValue = bondsHolding.units * bondsPrice;
  const totalAfter = stocksValue + bondsValue + depositEur;
  const stocksShortfall = Math.max(0, totalAfter * targetStocksWeight - stocksValue);
  const stocksDeposit = Math.min(depositEur, stocksShortfall);
  const bondsDeposit = depositEur - stocksDeposit;

  return {
    stocksHolding: buyHolding(stocksHolding, stocksDeposit, stocksPrice),
    bondsHolding: buyHolding(bondsHolding, bondsDeposit, bondsPrice),
  };
}

function transferFromOverweight(
  overweight: UcitsEtfHolding,
  overweightPrice: number,
  overweightTargetWeight: number,
  underweight: UcitsEtfHolding,
  underweightPrice: number,
  excessEur: number,
): {
  readonly overweight: UcitsEtfHolding;
  readonly underweight: UcitsEtfHolding;
  readonly realizedTaxEur: number;
} {
  const gainRatio = Math.max(0, (overweightPrice - overweight.pmc) / overweightPrice);
  const effectiveTaxPerEuro = overweight.taxRate * gainRatio;
  const grossSaleEur = excessEur / (1 - overweightTargetWeight * effectiveTaxPerEuro);
  const sale = sellHolding(overweight, grossSaleEur, overweightPrice);

  return {
    overweight: sale.holding,
    underweight: buyHolding(underweight, sale.netProceedsEur, underweightPrice),
    realizedTaxEur: sale.taxEur,
  };
}

export function rebalanceHoldings(
  stocksHolding: UcitsEtfHolding,
  bondsHolding: UcitsEtfHolding,
  targetStocksWeight: number,
  stocksPrice: number,
  bondsPrice: number,
): RebalanceResult {
  const stocksValue = stocksHolding.units * stocksPrice;
  const bondsValue = bondsHolding.units * bondsPrice;
  const totalValue = stocksValue + bondsValue;
  const stocksExcess = stocksValue - totalValue * targetStocksWeight;

  if (stocksExcess > 0) {
    const transfer = transferFromOverweight(
      stocksHolding,
      stocksPrice,
      targetStocksWeight,
      bondsHolding,
      bondsPrice,
      stocksExcess,
    );
    return {
      stocksHolding: transfer.overweight,
      bondsHolding: transfer.underweight,
      realizedTaxEur: transfer.realizedTaxEur,
    };
  }

  if (stocksExcess < 0) {
    const transfer = transferFromOverweight(
      bondsHolding,
      bondsPrice,
      1 - targetStocksWeight,
      stocksHolding,
      stocksPrice,
      -stocksExcess,
    );
    return {
      stocksHolding: transfer.underweight,
      bondsHolding: transfer.overweight,
      realizedTaxEur: transfer.realizedTaxEur,
    };
  }

  return { stocksHolding, bondsHolding, realizedTaxEur: 0 };
}
