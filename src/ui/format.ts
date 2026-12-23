const EUR_LOCALE = 'it-IT';

const eurFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const compactEurFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const percentTwoDecimalFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentOneDecimalFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  style: 'percent',
  maximumFractionDigits: 1,
});

const decimalOneFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  maximumFractionDigits: 1,
});

const decimalFourFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const compactNumberFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  notation: 'compact',
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat(EUR_LOCALE, {
  maximumFractionDigits: 0,
  useGrouping: true,
});

export function formatEur(value: number): string {
  return eurFormatter.format(value);
}

export function formatAxisEur(value: number): string {
  return compactEurFormatter.format(value);
}

export function formatPercent(rate: number): string {
  return percentTwoDecimalFormatter.format(rate);
}

export function formatSharePct(pct: number): string {
  return percentOneDecimalFormatter.format(pct / 100);
}

export function formatRecoveryYears(years: number | null): string {
  if (years === null) {
    return '—';
  }
  if (!Number.isFinite(years)) {
    return 'Unrecovered';
  }
  return `${decimalOneFormatter.format(years)} yr`;
}

export function formatPortfolioVariance(variance: number): string {
  return decimalFourFormatter.format(variance);
}

export function formatTerminalWealthVariance(varianceEurSq: number): string {
  return `${compactNumberFormatter.format(varianceEurSq)} €²`;
}

export function formatInteger(value: number): string {
  return integerFormatter.format(value);
}
