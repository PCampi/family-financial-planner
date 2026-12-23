import { createPrng, type SeededPrng } from './prng';
import {
  buyHolding,
  calculatePortfolioNetLiquidatableWealth,
  createHolding,
  type UcitsEtfHolding,
} from './tax';
import type {
  SimulationInput,
  SimulationResult,
  YearlyPercentilePoint,
} from './types';

const MONTHS_PER_YEAR = 12;
const MONTHLY_DT = 1 / MONTHS_PER_YEAR;

interface MonthlyGbmParams {
  readonly drift: number;
  readonly diffusion: number;
}

interface SimulatedYearArrays {
  readonly nominalByYear: readonly Float64Array[];
  readonly realByYear: readonly Float64Array[];
}

function computeMonthlyGbmParams(
  expectedReturn: number,
  volatility: number,
): MonthlyGbmParams {
  const continuousDrift = Math.log(1 + expectedReturn) - 0.5 * volatility * volatility;
  return {
    drift: continuousDrift * MONTHLY_DT,
    diffusion: volatility * Math.sqrt(MONTHLY_DT),
  };
}

function percentile(sortedValues: Float64Array, quantile: number): number {
  const lastIndex = sortedValues.length - 1;
  const position = quantile * lastIndex;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lowerValue = sortedValues[lowerIndex]!;
  const upperValue = sortedValues[upperIndex]!;
  const weight = position - lowerIndex;
  return lowerValue + (upperValue - lowerValue) * weight;
}

function applyAllocationDeposit(
  stocksHolding: UcitsEtfHolding,
  bondsHolding: UcitsEtfHolding,
  depositEur: number,
  targetStocksWeight: number,
  stocksPrice: number,
  bondsPrice: number,
): readonly [UcitsEtfHolding, UcitsEtfHolding] {
  const stocksDeposit = depositEur * targetStocksWeight;
  const bondsDeposit = depositEur - stocksDeposit;
  return [
    buyHolding(stocksHolding, stocksDeposit, stocksPrice),
    buyHolding(bondsHolding, bondsDeposit, bondsPrice),
  ];
}

function simulatePathsByYear(
  input: SimulationInput,
  prng: SeededPrng,
): SimulatedYearArrays {
  const [initialStocksHolding, initialBondsHolding] = applyAllocationDeposit(
    createHolding(input.stocksTaxRate),
    createHolding(input.bondsTaxRate),
    input.initialLumpSumEur,
    input.targetStocksWeight,
    1,
    1,
  );

  const stocksGbm = computeMonthlyGbmParams(input.stocksExpectedReturn, input.stocksVolatility);
  const bondsGbm = computeMonthlyGbmParams(input.bondsExpectedReturn, input.bondsVolatility);
  const rho = input.assetCorrelation;
  const corrComplement = Math.sqrt(1 - rho * rho);
  const monthlyInflationFactor = (1 + input.inflationRate) ** MONTHLY_DT;

  const nominalByYear = Array.from(
    { length: input.timeHorizonYears },
    () => new Float64Array(input.numPaths),
  );
  const realByYear = Array.from(
    { length: input.timeHorizonYears },
    () => new Float64Array(input.numPaths),
  );

  for (let pathIndex = 0; pathIndex < input.numPaths; pathIndex += 1) {
    let stocksHolding = initialStocksHolding;
    let bondsHolding = initialBondsHolding;
    let stocksPrice = 1;
    let bondsPrice = 1;
    let cpi = 1;

    for (let yearIndex = 0; yearIndex < input.timeHorizonYears; yearIndex += 1) {
      for (let month = 0; month < MONTHS_PER_YEAR; month += 1) {
        const depositEur = input.indexContributionsToInflation
          ? input.monthlyContributionEur * cpi
          : input.monthlyContributionEur;
        [stocksHolding, bondsHolding] = applyAllocationDeposit(
          stocksHolding,
          bondsHolding,
          depositEur,
          input.targetStocksWeight,
          stocksPrice,
          bondsPrice,
        );

        const [z1, z2] = prng.nextStandardNormalPair();
        const bondsShock = rho * z1 + corrComplement * z2;
        stocksPrice *= Math.exp(stocksGbm.drift + stocksGbm.diffusion * z1);
        bondsPrice *= Math.exp(bondsGbm.drift + bondsGbm.diffusion * bondsShock);
        cpi *= monthlyInflationFactor;
      }

      const nominalNet = calculatePortfolioNetLiquidatableWealth(
        stocksHolding,
        stocksPrice,
        bondsHolding,
        bondsPrice,
      );
      nominalByYear[yearIndex]![pathIndex] = nominalNet;
      realByYear[yearIndex]![pathIndex] = nominalNet / cpi;
    }
  }

  return { nominalByYear, realByYear };
}

function aggregateYearlySeries(
  initialLumpSumEur: number,
  simulated: SimulatedYearArrays,
): readonly YearlyPercentilePoint[] {
  const series: YearlyPercentilePoint[] = [
    {
      year: 0,
      realP5: initialLumpSumEur,
      realP50: initialLumpSumEur,
      realP95: initialLumpSumEur,
      nominalP50: initialLumpSumEur,
    },
  ];

  for (let yearIndex = 0; yearIndex < simulated.nominalByYear.length; yearIndex += 1) {
    const sortedNominal = simulated.nominalByYear[yearIndex]!.slice().sort();
    const sortedReal = simulated.realByYear[yearIndex]!.slice().sort();

    series.push({
      year: yearIndex + 1,
      realP5: percentile(sortedReal, 0.05),
      realP50: percentile(sortedReal, 0.5),
      realP95: percentile(sortedReal, 0.95),
      nominalP50: percentile(sortedNominal, 0.5),
    });
  }

  return series;
}

export function runSimulation(
  input: SimulationInput,
  prng: SeededPrng = createPrng(input.seed),
): SimulationResult {
  const simulated = simulatePathsByYear(input, prng);
  const yearlySeries = aggregateYearlySeries(input.initialLumpSumEur, simulated);
  const terminal = yearlySeries[yearlySeries.length - 1]!;

  return {
    yearlySeries,
    terminalRealMedian: terminal.realP50,
    terminalNominalMedian: terminal.nominalP50,
  };
}
