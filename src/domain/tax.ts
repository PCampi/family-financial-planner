export const STOCKS_TAX_RATE = 0.26;
export const GOVERNMENT_BONDS_TAX_RATE = 0.125;

export interface UcitsEtfHolding {
  readonly units: number;
  readonly pmc: number;
  readonly taxRate: number;
}

export interface LiquidationResult {
  readonly grossEur: number;
  readonly realizedGainEur: number;
  readonly taxEur: number;
  readonly netEur: number;
}

export function createHolding(taxRate: number): UcitsEtfHolding {
  return { units: 0, pmc: 0, taxRate };
}

export function buyHolding(
  holding: UcitsEtfHolding,
  amountEur: number,
  unitPrice: number,
): UcitsEtfHolding {
  if (amountEur < 0 || !Number.isFinite(amountEur)) {
    throw new RangeError('Buy amount must be a finite non-negative number');
  }
  if (unitPrice <= 0 || !Number.isFinite(unitPrice)) {
    throw new RangeError('Unit price must be a finite positive number');
  }
  if (amountEur === 0) {
    return holding;
  }

  const addedUnits = amountEur / unitPrice;
  const totalUnits = holding.units + addedUnits;
  const totalCostEur = holding.units * holding.pmc + amountEur;

  return {
    units: totalUnits,
    pmc: totalCostEur / totalUnits,
    taxRate: holding.taxRate,
  };
}

export function calculateHypotheticalLiquidation(
  holding: UcitsEtfHolding,
  unitPrice: number,
): LiquidationResult {
  if (unitPrice < 0 || !Number.isFinite(unitPrice)) {
    throw new RangeError('Unit price must be a finite non-negative number');
  }

  const grossEur = holding.units * unitPrice;
  const costBasisEur = holding.units * holding.pmc;
  const realizedGainEur = Math.max(0, grossEur - costBasisEur);
  const taxEur = realizedGainEur * holding.taxRate;

  return {
    grossEur,
    realizedGainEur,
    taxEur,
    netEur: grossEur - taxEur,
  };
}

export function calculatePortfolioNetLiquidatableWealth(
  stocks: UcitsEtfHolding,
  stocksUnitPrice: number,
  bonds: UcitsEtfHolding,
  bondsUnitPrice: number,
): number {
  const stocksNet = calculateHypotheticalLiquidation(stocks, stocksUnitPrice).netEur;
  const bondsNet = calculateHypotheticalLiquidation(bonds, bondsUnitPrice).netEur;
  return stocksNet + bondsNet;
}
