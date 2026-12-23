export interface NumberInputResolution {
  readonly nextDraft: string | null;
  readonly committedValue: number | null;
}

function roundToDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function parseBoundedInput(
  raw: string,
  min: number,
  max: number,
  decimals = 0,
): number | null {
  if (raw.trim() === '') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.min(max, Math.max(min, roundToDecimals(parsed, decimals)));
}

export function resolveNumberInputChange(
  raw: string,
  min: number,
  max: number,
  decimals = 0,
): NumberInputResolution {
  const trimmed = raw.trim();
  const parsed = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(parsed)) {
    return { nextDraft: raw, committedValue: null };
  }
  const rounded = roundToDecimals(parsed, decimals);
  if (rounded >= min && rounded <= max) {
    return {
      nextDraft: String(rounded) === trimmed ? null : raw,
      committedValue: rounded,
    };
  }
  return { nextDraft: raw, committedValue: null };
}

export function resolveNumberInputCommit(
  raw: string,
  currentValue: number,
  min: number,
  max: number,
  decimals = 0,
): number | null {
  const clamped = parseBoundedInput(raw, min, max, decimals);
  return clamped !== null && clamped !== currentValue ? clamped : null;
}
