export function parseEurText(text: string | null): number {
  if (!text) {
    throw new Error('Expected non-empty EUR text');
  }
  const digits = text.replace(/[^0-9-]/g, '');
  const value = Number(digits);
  if (!Number.isFinite(value)) {
    throw new Error(`Could not parse EUR value from "${text}"`);
  }
  return value;
}
