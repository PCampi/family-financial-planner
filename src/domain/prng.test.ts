import { describe, expect, it } from 'vitest';
import { createPrng } from './prng';

describe('Deterministic seeded PRNG and Box-Muller transform', () => {
  it('reproduces standard Mulberry32 uniform values in [0, 1) and distinguishes seeds including negative seeds', () => {
    const prngA = createPrng(42);
    const prngB = createPrng(42);
    const prngZero = createPrng(0);
    const prngNegOne = createPrng(-1);

    const sampleA = Array.from({ length: 1_000 }, () => prngA.nextUniform());
    const sampleB = Array.from({ length: 1_000 }, () => prngB.nextUniform());

    expect(sampleA).toEqual(sampleB);
    expect(sampleA.every((value) => value >= 0 && value < 1)).toBe(true);

    // Independent Mulberry32 reference check for seed 0 and seed 1:
    expect(prngZero.nextUniform()).toBeCloseTo(0.26642920868471265, 12);
    expect(createPrng(1).nextUniform()).toBeCloseTo(0.6270739405881613, 12);
    // Seed -1 unsigned (0xffffffff) must produce a valid distinct value from seed 0x7fffffff
    const negOneFirst = prngNegOne.nextUniform();
    const halfMaxFirst = createPrng(0x7fffffff).nextUniform();
    expect(negOneFirst).toBeGreaterThanOrEqual(0);
    expect(negOneFirst).toBeLessThan(1);
    expect(negOneFirst).not.toBe(halfMaxFirst);
  });

  it('generates uncorrelated standard normal pairs with mean ~0 and variance ~1', () => {
    const prng = createPrng(12345);
    const count = 10_000;
    let sum1 = 0;
    let sum2 = 0;
    let sumSq1 = 0;
    let sumSq2 = 0;
    let sumProd = 0;

    for (let i = 0; i < count; i += 1) {
      const [z1, z2] = prng.nextStandardNormalPair();
      sum1 += z1;
      sum2 += z2;
      sumSq1 += z1 * z1;
      sumSq2 += z2 * z2;
      sumProd += z1 * z2;
    }

    const mean1 = sum1 / count;
    const mean2 = sum2 / count;
    const var1 = sumSq1 / count - mean1 * mean1;
    const var2 = sumSq2 / count - mean2 * mean2;
    const cov = sumProd / count - mean1 * mean2;

    expect(Math.abs(mean1)).toBeLessThan(0.05);
    expect(Math.abs(mean2)).toBeLessThan(0.05);
    expect(var1).toBeGreaterThan(0.92);
    expect(var1).toBeLessThan(1.08);
    expect(var2).toBeGreaterThan(0.92);
    expect(var2).toBeLessThan(1.08);
    expect(Math.abs(cov)).toBeLessThan(0.05);
  });
});
