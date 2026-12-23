export function parseItalianNumber(text: string | null): number {
  if (!text) {
    throw new Error('Expected non-empty numeric text');
  }
  const normalized = text.replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    throw new Error(`Could not parse Italian number from "${text}"`);
  }
  return value;
}

export const parseEurText = parseItalianNumber;
