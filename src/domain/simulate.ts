import { createPrng, type SeededPrng } from './prng';
import {
  buyHolding,
  calculatePortfolioNetLiquidatableWealth,
  createHolding,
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

function simulateNominalByYear(
  input: SimulationInput,
  prng: SeededPrng,
): readonly Float64Array[] {
  const stocksAmount = input.initialLumpSumEur * input.targetStocksWeight;
  const bondsAmount = input.initialLumpSumEur - stocksAmount;
  const stocksHolding = buyHolding(createHolding(input.stocksTaxRate), stocksAmount, 1);
  const bondsHolding = buyHolding(createHolding(input.bondsTaxRate), bondsAmount, 1);

  const stocksGbm = computeMonthlyGbmParams(input.stocksExpectedReturn, input.stocksVolatility);
  const bondsGbm = computeMonthlyGbmParams(input.bondsExpectedReturn, input.bondsVolatility);
  const rho = input.assetCorrelation;
  const corrComplement = Math.sqrt(1 - rho * rho);

  const nominalByYear = Array.from(
    { length: input.timeHorizonYears },
    () => new Float64Array(input.numPaths),
  );

  for (let pathIndex = 0; pathIndex < input.numPaths; pathIndex += 1) {
    let stocksPrice = 1;
    let bondsPrice = 1;

    for (let yearIndex = 0; yearIndex < input.timeHorizonYears; yearIndex += 1) {
      for (let month = 0; month < MONTHS_PER_YEAR; month += 1) {
        const [z1, z2] = prng.nextStandardNormalPair();
        const bondsShock = rho * z1 + corrComplement * z2;
        stocksPrice *= Math.exp(stocksGbm.drift + stocksGbm.diffusion * z1);
        bondsPrice *= Math.exp(bondsGbm.drift + bondsGbm.diffusion * bondsShock);
      }
      nominalByYear[yearIndex]![pathIndex] = calculatePortfolioNetLiquidatableWealth(
        stocksHolding,
        stocksPrice,
        bondsHolding,
        bondsPrice,
      );
    }
  }

  return nominalByYear;
}

function aggregateYearlySeries(
  initialLumpSumEur: number,
  inflationRate: number,
  nominalByYear: readonly Float64Array[],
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

  for (let yearIndex = 0; yearIndex < nominalByYear.length; yearIndex += 1) {
    const year = yearIndex + 1;
    const sortedNominal = nominalByYear[yearIndex]!.slice().sort();
    const deflator = (1 + inflationRate) ** year;

    series.push({
      year,
      realP5: percentile(sortedNominal, 0.05) / deflator,
      realP50: percentile(sortedNominal, 0.5) / deflator,
      realP95: percentile(sortedNominal, 0.95) / deflator,
      nominalP50: percentile(sortedNominal, 0.5),
    });
  }

  return series;
}

export function runSimulation(
  input: SimulationInput,
  prng: SeededPrng = createPrng(input.seed),
): SimulationResult {
  const nominalByYear = simulateNominalByYear(input, prng);
  const yearlySeries = aggregateYearlySeries(
    input.initialLumpSumEur,
    input.inflationRate,
    nominalByYear,
  );
  const terminal = yearlySeries[yearlySeries.length - 1]!;

  return {
    yearlySeries,
    terminalRealMedian: terminal.realP50,
    terminalNominalMedian: terminal.nominalP50,
  };
}
