export const STOCKS_TAX_RATE = 0.26;
export const GOVERNMENT_BONDS_TAX_RATE = 0.125;
export const CORPORATE_BONDS_TAX_RATE = 0.26;

export type BondsTaxProfile = 'government' | 'corporate';

export const BONDS_TAX_RATES: Readonly<Record<BondsTaxProfile, number>> = {
  government: GOVERNMENT_BONDS_TAX_RATE,
  corporate: CORPORATE_BONDS_TAX_RATE,
};

const ZERO_UNITS_EPSILON = 1e-12;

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

export interface SaleResult {
  readonly holding: UcitsEtfHolding;
  readonly grossProceedsEur: number;
  readonly realizedGainEur: number;
  readonly taxEur: number;
  readonly netProceedsEur: number;
}

function assertNonNegativeAmount(amountEur: number): void {
  if (amountEur < 0 || !Number.isFinite(amountEur)) {
    throw new RangeError('Amount must be a finite non-negative number');
  }
}

function assertPositivePrice(unitPrice: number): void {
  if (unitPrice <= 0 || !Number.isFinite(unitPrice)) {
    throw new RangeError('Unit price must be a finite positive number');
  }
}

export function createHolding(taxRate: number): UcitsEtfHolding {
  return { units: 0, pmc: 0, taxRate };
}

export function buyHolding(
  holding: UcitsEtfHolding,
  amountEur: number,
  unitPrice: number,
): UcitsEtfHolding {
  assertNonNegativeAmount(amountEur);
  assertPositivePrice(unitPrice);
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

export function sellHolding(
  holding: UcitsEtfHolding,
  grossAmountEur: number,
  unitPrice: number,
): SaleResult {
  assertNonNegativeAmount(grossAmountEur);
  assertPositivePrice(unitPrice);

  const unitsSold = Math.min(holding.units, grossAmountEur / unitPrice);
  const grossProceedsEur = unitsSold * unitPrice;
  const costBasisSoldEur = unitsSold * holding.pmc;
  const realizedGainEur = Math.max(0, grossProceedsEur - costBasisSoldEur);
  const taxEur = realizedGainEur * holding.taxRate;
  const remainingUnits = holding.units - unitsSold;
  const nextHolding: UcitsEtfHolding =
    remainingUnits < ZERO_UNITS_EPSILON
      ? createHolding(holding.taxRate)
      : { units: remainingUnits, pmc: holding.pmc, taxRate: holding.taxRate };

  return {
    holding: nextHolding,
    grossProceedsEur,
    realizedGainEur,
    taxEur,
    netProceedsEur: grossProceedsEur - taxEur,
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
