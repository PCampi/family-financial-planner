export interface SeededPrng {
  readonly nextUniform: () => number;
  readonly nextStandardNormalPair: () => readonly [number, number];
}

export function createPrng(seed: number): SeededPrng {
  let state = seed >>> 0;

  const nextUniform = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };

  const nextStandardNormalPair = (): readonly [number, number] => {
    const u1 = Math.max(nextUniform(), Number.MIN_VALUE);
    const u2 = nextUniform();
    const radius = Math.sqrt(-2 * Math.log(u1));
    const angle = 2 * Math.PI * u2;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  };

  return { nextUniform, nextStandardNormalPair };
}
