const MONTHS_PER_YEAR = 12;
const IRR_BISECTION_STEPS = 60;

export interface PathDrawdownMetrics {
  readonly maxDrawdown: number;
  readonly recoveryYears: number;
  readonly unrecovered: boolean;
}

export interface RecoverySummary {
  readonly maxDrawdownMedian: number;
  readonly timeToRecoveryMedianYears: number;
  readonly timeToRecoveryConditionalMeanYears: number | null;
  readonly unrecoveredPathsPct: number;
}

export function percentile(sortedValues: Float64Array, quantile: number): number {
  const lastIndex = sortedValues.length - 1;
  const position = quantile * lastIndex;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lowerValue = sortedValues[lowerIndex]!;
  const upperValue = sortedValues[upperIndex]!;
  if (lowerValue === upperValue) {
    return lowerValue;
  }
  const weight = position - lowerIndex;
  return lowerValue + (upperValue - lowerValue) * weight;
}

function futureValueOfOutflows(outflows: Float64Array, monthlyFactor: number): number {
  let acc = 0;
  for (let m = 0; m < outflows.length; m += 1) {
    acc = (acc + outflows[m]!) * monthlyFactor;
  }
  return acc;
}

export function calculateRealIrr(
  realMonthlyOutflows: Float64Array,
  terminalRealWealth: number,
): number {
  if (!realMonthlyOutflows.some((amount) => amount > 0)) {
    return 0;
  }

  let low = 0;
  let high = 1;
  while (futureValueOfOutflows(realMonthlyOutflows, high) < terminalRealWealth) {
    high *= 2;
  }

  for (let step = 0; step < IRR_BISECTION_STEPS; step += 1) {
    const mid = (low + high) / 2;
    if (futureValueOfOutflows(realMonthlyOutflows, mid) < terminalRealWealth) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const monthlyFactor = (low + high) / 2;
  return monthlyFactor ** MONTHS_PER_YEAR - 1;
}

export function calculateDrawdownMetrics(realTwrSeries: Float64Array): PathDrawdownMetrics {
  let runningPeak = realTwrSeries[0]!;
  let runningPeakMonth = 0;
  let maxDrawdown = 0;
  let maxDrawdownPeak = runningPeak;
  let maxDrawdownPeakMonth = runningPeakMonth;
  let maxDrawdownTroughMonth = runningPeakMonth;

  for (let month = 1; month < realTwrSeries.length; month += 1) {
    const value = realTwrSeries[month]!;
    if (value >= runningPeak) {
      runningPeak = value;
      runningPeakMonth = month;
    } else {
      const drawdown = (runningPeak - value) / runningPeak;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
        maxDrawdownPeak = runningPeak;
        maxDrawdownPeakMonth = runningPeakMonth;
        maxDrawdownTroughMonth = month;
      }
    }
  }

  if (maxDrawdown === 0) {
    return { maxDrawdown: 0, recoveryYears: 0, unrecovered: false };
  }

  const recoveryMonth = realTwrSeries.findIndex(
    (value, month) => month > maxDrawdownTroughMonth && value >= maxDrawdownPeak,
  );
  if (recoveryMonth === -1) {
    return {
      maxDrawdown,
      recoveryYears: Number.POSITIVE_INFINITY,
      unrecovered: true,
    };
  }

  return {
    maxDrawdown,
    recoveryYears: (recoveryMonth - maxDrawdownPeakMonth) / MONTHS_PER_YEAR,
    unrecovered: false,
  };
}

export function aggregateRecoveryMetrics(
  pathMetrics: readonly PathDrawdownMetrics[],
): RecoverySummary {
  const count = pathMetrics.length;
  const drawdowns = new Float64Array(count);
  const recoveries = new Float64Array(count);
  let recoveredSum = 0;
  let recoveredCount = 0;
  let unrecoveredCount = 0;

  for (let i = 0; i < count; i += 1) {
    const item = pathMetrics[i]!;
    drawdowns[i] = item.maxDrawdown;
    recoveries[i] = item.recoveryYears;
    if (item.unrecovered) {
      unrecoveredCount += 1;
    } else {
      recoveredSum += item.recoveryYears;
      recoveredCount += 1;
    }
  }

  drawdowns.sort();
  recoveries.sort();

  return {
    maxDrawdownMedian: percentile(drawdowns, 0.5),
    timeToRecoveryMedianYears: percentile(recoveries, 0.5),
    timeToRecoveryConditionalMeanYears: recoveredCount > 0 ? recoveredSum / recoveredCount : null,
    unrecoveredPathsPct: (unrecoveredCount / count) * 100,
  };
}

export function calculatePortfolioVariance(
  targetStocksWeight: number,
  stocksVolatility: number,
  bondsVolatility: number,
  assetCorrelation: number,
): number {
  const bondsWeight = 1 - targetStocksWeight;
  const stocksTerm = (targetStocksWeight * stocksVolatility) ** 2;
  const bondsTerm = (bondsWeight * bondsVolatility) ** 2;
  const covTerm =
    2 * targetStocksWeight * bondsWeight * assetCorrelation * stocksVolatility * bondsVolatility;
  return stocksTerm + bondsTerm + covTerm;
}

export function calculatePopulationVariance(values: Float64Array): number {
  if (values.length === 0) {
    return 0;
  }

  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i]!;
  }
  const mean = sum / values.length;

  let sumSqDiff = 0;
  for (let i = 0; i < values.length; i += 1) {
    const diff = values[i]! - mean;
    sumSqDiff += diff * diff;
  }
  return sumSqDiff / values.length;
}
