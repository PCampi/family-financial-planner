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

export function formatEur(value: number): string {
  return eurFormatter.format(value);
}

export function formatAxisEur(value: number): string {
  return compactEurFormatter.format(value);
}
