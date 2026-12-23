import {
  aggregateRecoveryMetrics,
  calculateAnnualizedLogReturnVariance,
  calculateDrawdownMetrics,
  calculatePopulationVariance,
  calculateRealIrr,
  percentile,
  type PathDrawdownMetrics,
} from './analytics';
import {
  createMonthlyInflationParams,
  stepMonthlyInflation,
  type MonthlyInflationParams,
} from './inflation';
import { createPrng, type SeededPrng } from './prng';
import {
  rebalanceHoldings,
  routeCashFlowFirstDeposit,
  shouldRebalanceAtMonth,
} from './rebalance';
import { sampleAssetShocks } from './returns';
import { buildYearlyTargets, type YearlyTargetLookup } from './schedule';
import {
  calculatePortfolioNetLiquidatableWealth,
  createHolding,
  type UcitsEtfHolding,
} from './tax';
import type {
  SimulationAnalytics,
  SimulationInput,
  SimulationResult,
  YearlyAllocationPoint,
  YearlyPercentilePoint,
} from './types';

const MONTHS_PER_YEAR = 12;
const MONTHLY_DT = 1 / MONTHS_PER_YEAR;

interface MonthlyGbmParams {
  readonly drift: number;
  readonly diffusion: number;
}

interface PathModelConstants {
  readonly initialStocksHolding: UcitsEtfHolding;
  readonly initialBondsHolding: UcitsEtfHolding;
  readonly targets: YearlyTargetLookup;
  readonly stocksGbm: MonthlyGbmParams;
  readonly bondsGbm: MonthlyGbmParams;
  readonly corrComplement: number;
  readonly inflation: MonthlyInflationParams;
}

interface SimulatedBatch {
  readonly nominalByYear: readonly Float64Array[];
  readonly realByYear: readonly Float64Array[];
  readonly stocksWeightByYear: readonly Float64Array[];
  readonly targets: YearlyTargetLookup;
  readonly realIrrs: Float64Array;
  readonly realTwrCagrs: Float64Array;
  readonly nominalTwrCagrs: Float64Array;
  readonly nominalLogTwrs: Float64Array;
  readonly drawdowns: readonly PathDrawdownMetrics[];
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

function createPathConstants(input: SimulationInput): PathModelConstants {
  const targets = buildYearlyTargets(input.allocationSchedule, input.timeHorizonYears);
  const initialTargetStocksWeight = targets.targetStocksByYear[0]!;
  const { stocksHolding: initialStocksHolding, bondsHolding: initialBondsHolding } =
    routeCashFlowFirstDeposit(
      createHolding(input.stocksTaxRate),
      createHolding(input.bondsTaxRate),
      input.initialLumpSumEur,
      initialTargetStocksWeight,
      1,
      1,
    );
  return {
    initialStocksHolding,
    initialBondsHolding,
    targets,
    stocksGbm: computeMonthlyGbmParams(input.stocksExpectedReturn, input.stocksVolatility),
    bondsGbm: computeMonthlyGbmParams(input.bondsExpectedReturn, input.bondsVolatility),
    corrComplement: Math.sqrt(1 - input.assetCorrelation * input.assetCorrelation),
    inflation: createMonthlyInflationParams(
      input.inflationModel,
      input.inflationRate,
      input.inflationVolatility,
    ),
  };
}

function computeRealisedStocksWeight(
  stocksHolding: UcitsEtfHolding,
  stocksPrice: number,
  bondsHolding: UcitsEtfHolding,
  bondsPrice: number,
  fallbackTargetWeight: number,
): number {
  const stocksValue = stocksHolding.units * stocksPrice;
  const totalGross = stocksValue + bondsHolding.units * bondsPrice;
  return totalGross > 0 ? stocksValue / totalGross : fallbackTargetWeight;
}

function simulateSinglePath(
  input: SimulationInput,
  constants: PathModelConstants,
  prng: SeededPrng,
  pathIndex: number,
  nominalByYear: readonly Float64Array[],
  realByYear: readonly Float64Array[],
  stocksWeightByYear: readonly Float64Array[],
  realMonthlyOutflows: Float64Array,
  realTwrSeries: Float64Array,
): {
  readonly realIrr: number;
  readonly realTwrCagr: number;
  readonly nominalTwrCagr: number;
  readonly nominalLogTwr: number;
  readonly drawdown: PathDrawdownMetrics;
} {
  let stocksHolding = constants.initialStocksHolding;
  let bondsHolding = constants.initialBondsHolding;
  let stocksPrice = 1;
  let bondsPrice = 1;
  let cpi = 1;
  let monthlyInflationLogRate = constants.inflation.targetMonthlyLogRate;
  let nominalTwr = 1;
  let realTwr = 1;

  realMonthlyOutflows.fill(0);
  realMonthlyOutflows[0] = input.initialLumpSumEur;
  realTwrSeries[0] = 1;

  for (let yearIndex = 0; yearIndex < input.timeHorizonYears; yearIndex += 1) {
    const targetStocksWeight = constants.targets.targetStocksByYear[yearIndex]!;
    const isBoundaryYear = constants.targets.isBoundaryByYear[yearIndex] === 1;

    for (let month = 0; month < MONTHS_PER_YEAR; month += 1) {
      const monthIndex = yearIndex * MONTHS_PER_YEAR + month;
      const depositEur = input.indexContributionsToInflation
        ? input.monthlyContributionEur * cpi
        : input.monthlyContributionEur;
      realMonthlyOutflows[monthIndex] = realMonthlyOutflows[monthIndex]! + depositEur / cpi;

      const afterDeposit = routeCashFlowFirstDeposit(
        stocksHolding,
        bondsHolding,
        depositEur,
        targetStocksWeight,
        stocksPrice,
        bondsPrice,
      );
      stocksHolding = afterDeposit.stocksHolding;
      bondsHolding = afterDeposit.bondsHolding;

      const startGross = stocksHolding.units * stocksPrice + bondsHolding.units * bondsPrice;
      const isPeriodStart = isBoundaryYear && month === 0;
      if (
        shouldRebalanceAtMonth(
          input.rebalanceSchedule,
          monthIndex,
          isPeriodStart,
          input.rebalanceOnPeriodChange,
        )
      ) {
        const rebalanced = rebalanceHoldings(
          stocksHolding,
          bondsHolding,
          targetStocksWeight,
          stocksPrice,
          bondsPrice,
        );
        stocksHolding = rebalanced.stocksHolding;
        bondsHolding = rebalanced.bondsHolding;
      }

      const [stocksShock, bondsShock] = sampleAssetShocks(
        input.returnModel,
        input.assetCorrelation,
        constants.corrComplement,
        prng,
      );
      stocksPrice *= Math.exp(constants.stocksGbm.drift + constants.stocksGbm.diffusion * stocksShock);
      bondsPrice *= Math.exp(constants.bondsGbm.drift + constants.bondsGbm.diffusion * bondsShock);
      const inflationStep = stepMonthlyInflation(monthlyInflationLogRate, constants.inflation, prng);
      monthlyInflationLogRate = inflationStep.monthlyLogRate;
      cpi *= inflationStep.monthlyFactor;

      if (startGross > 0) {
        const endGross = stocksHolding.units * stocksPrice + bondsHolding.units * bondsPrice;
        const monthlyNomFactor = endGross / startGross;
        nominalTwr *= monthlyNomFactor;
        realTwr *= monthlyNomFactor / inflationStep.monthlyFactor;
      }
      realTwrSeries[monthIndex + 1] = realTwr;
    }

    const nominalNet = calculatePortfolioNetLiquidatableWealth(
      stocksHolding,
      stocksPrice,
      bondsHolding,
      bondsPrice,
    );
    nominalByYear[yearIndex]![pathIndex] = nominalNet;
    realByYear[yearIndex]![pathIndex] = nominalNet / cpi;
    stocksWeightByYear[yearIndex]![pathIndex] = computeRealisedStocksWeight(
      stocksHolding,
      stocksPrice,
      bondsHolding,
      bondsPrice,
      targetStocksWeight,
    );
  }

  const terminalReal = realByYear[input.timeHorizonYears - 1]![pathIndex]!;
  return {
    realIrr: calculateRealIrr(realMonthlyOutflows, terminalReal),
    realTwrCagr: realTwr ** (1 / input.timeHorizonYears) - 1,
    nominalTwrCagr: nominalTwr ** (1 / input.timeHorizonYears) - 1,
    nominalLogTwr: Math.log(nominalTwr),
    drawdown: calculateDrawdownMetrics(realTwrSeries),
  };
}

function createYearlyMatrix(timeHorizonYears: number, numPaths: number): readonly Float64Array[] {
  return Array.from({ length: timeHorizonYears }, () => new Float64Array(numPaths));
}

function simulatePaths(input: SimulationInput, prng: SeededPrng): SimulatedBatch {
  const constants = createPathConstants(input);
  const totalMonths = input.timeHorizonYears * MONTHS_PER_YEAR;
  const nominalByYear = createYearlyMatrix(input.timeHorizonYears, input.numPaths);
  const realByYear = createYearlyMatrix(input.timeHorizonYears, input.numPaths);
  const stocksWeightByYear = createYearlyMatrix(input.timeHorizonYears, input.numPaths);
  const realIrrs = new Float64Array(input.numPaths);
  const realTwrCagrs = new Float64Array(input.numPaths);
  const nominalTwrCagrs = new Float64Array(input.numPaths);
  const nominalLogTwrs = new Float64Array(input.numPaths);
  const drawdowns: PathDrawdownMetrics[] = new Array(input.numPaths);

  const realMonthlyOutflows = new Float64Array(totalMonths);
  const realTwrSeries = new Float64Array(totalMonths + 1);

  for (let pathIndex = 0; pathIndex < input.numPaths; pathIndex += 1) {
    const pathResult = simulateSinglePath(
      input,
      constants,
      prng,
      pathIndex,
      nominalByYear,
      realByYear,
      stocksWeightByYear,
      realMonthlyOutflows,
      realTwrSeries,
    );
    realIrrs[pathIndex] = pathResult.realIrr;
    realTwrCagrs[pathIndex] = pathResult.realTwrCagr;
    nominalTwrCagrs[pathIndex] = pathResult.nominalTwrCagr;
    nominalLogTwrs[pathIndex] = pathResult.nominalLogTwr;
    drawdowns[pathIndex] = pathResult.drawdown;
  }

  return {
    nominalByYear,
    realByYear,
    stocksWeightByYear,
    targets: constants.targets,
    realIrrs,
    realTwrCagrs,
    nominalTwrCagrs,
    nominalLogTwrs,
    drawdowns,
  };
}

function aggregateYearlySeries(
  initialLumpSumEur: number,
  simulated: SimulatedBatch,
): readonly YearlyPercentilePoint[] {
  const series: YearlyPercentilePoint[] = [
    {
      year: 0,
      realP2_5: initialLumpSumEur,
      realP5: initialLumpSumEur,
      realP50: initialLumpSumEur,
      realP95: initialLumpSumEur,
      realP97_5: initialLumpSumEur,
      nominalP50: initialLumpSumEur,
    },
  ];

  for (let yearIndex = 0; yearIndex < simulated.nominalByYear.length; yearIndex += 1) {
    const sortedNominal = simulated.nominalByYear[yearIndex]!.slice().sort();
    const sortedReal = simulated.realByYear[yearIndex]!.slice().sort();

    series.push({
      year: yearIndex + 1,
      realP2_5: percentile(sortedReal, 0.025),
      realP5: percentile(sortedReal, 0.05),
      realP50: percentile(sortedReal, 0.5),
      realP95: percentile(sortedReal, 0.95),
      realP97_5: percentile(sortedReal, 0.975),
      nominalP50: percentile(sortedNominal, 0.5),
    });
  }

  return series;
}

function aggregateYearlyAllocation(simulated: SimulatedBatch): readonly YearlyAllocationPoint[] {
  const initialTarget = simulated.targets.targetStocksByYear[0]!;
  const series: YearlyAllocationPoint[] = [
    {
      year: 0,
      realisedStocksWeight: initialTarget,
      realisedBondsWeight: 1 - initialTarget,
      targetStocksWeight: initialTarget,
    },
  ];

  for (let yearIndex = 0; yearIndex < simulated.stocksWeightByYear.length; yearIndex += 1) {
    const sortedWeights = simulated.stocksWeightByYear[yearIndex]!.slice().sort();
    const realisedStocksWeight = percentile(sortedWeights, 0.5);
    series.push({
      year: yearIndex + 1,
      realisedStocksWeight,
      realisedBondsWeight: 1 - realisedStocksWeight,
      targetStocksWeight: simulated.targets.targetStocksByYear[yearIndex]!,
    });
  }

  return series;
}

function aggregateAnalytics(
  input: SimulationInput,
  simulated: SimulatedBatch,
): SimulationAnalytics {
  const sortedIrrs = simulated.realIrrs.slice().sort();
  const sortedRealTwrs = simulated.realTwrCagrs.slice().sort();
  const sortedNominalTwrs = simulated.nominalTwrCagrs.slice().sort();
  const recovery = aggregateRecoveryMetrics(simulated.drawdowns);
  const terminalRealPaths = simulated.realByYear[input.timeHorizonYears - 1]!;

  return {
    realIrrMedian: percentile(sortedIrrs, 0.5),
    realTwrCagrMedian: percentile(sortedRealTwrs, 0.5),
    nominalTwrCagrMedian: percentile(sortedNominalTwrs, 0.5),
    portfolioVariance: calculateAnnualizedLogReturnVariance(
      simulated.nominalLogTwrs,
      input.timeHorizonYears,
    ),
    terminalWealthVariance: calculatePopulationVariance(terminalRealPaths),
    maxDrawdownMedian: recovery.maxDrawdownMedian,
    timeToRecoveryMedianYears: recovery.timeToRecoveryMedianYears,
    timeToRecoveryConditionalMeanYears: recovery.timeToRecoveryConditionalMeanYears,
    unrecoveredPathsPct: recovery.unrecoveredPathsPct,
  };
}

export function runSimulation(
  input: SimulationInput,
  prng: SeededPrng = createPrng(input.seed),
): SimulationResult {
  const simulated = simulatePaths(input, prng);
  const yearlySeries = aggregateYearlySeries(input.initialLumpSumEur, simulated);
  const yearlyAllocation = aggregateYearlyAllocation(simulated);
  const terminal = yearlySeries[yearlySeries.length - 1]!;

  return {
    yearlySeries,
    yearlyAllocation,
    terminalRealMedian: terminal.realP50,
    terminalNominalMedian: terminal.nominalP50,
    analytics: aggregateAnalytics(input, simulated),
  };
}
