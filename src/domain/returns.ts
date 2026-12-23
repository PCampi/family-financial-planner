import type { SeededPrng } from './prng';

export type ReturnModel =
  | 'gbm'
  | 'student-t-mild'
  | 'student-t-moderate'
  | 'student-t-severe';

export const STUDENT_T_DEGREES_OF_FREEDOM: Readonly<Record<Exclude<ReturnModel, 'gbm'>, number>> = {
  'student-t-mild': 10,
  'student-t-moderate': 5,
  'student-t-severe': 3,
};

export function sampleChiSquared(prng: SeededPrng, degreesOfFreedom: number): number {
  let sum = 0;
  const pairs = Math.floor(degreesOfFreedom / 2);
  for (let i = 0; i < pairs; i += 1) {
    const u = Math.max(prng.nextUniform(), Number.MIN_VALUE);
    sum += -2 * Math.log(u);
  }
  if (degreesOfFreedom % 2 === 1) {
    const [z] = prng.nextStandardNormalPair();
    sum += z * z;
  }
  return sum;
}

export function sampleAssetShocks(
  returnModel: ReturnModel,
  assetCorrelation: number,
  corrComplement: number,
  prng: SeededPrng,
): readonly [number, number] {
  const [z1, z2] = prng.nextStandardNormalPair();
  const x1 = z1;
  const x2 = assetCorrelation * z1 + corrComplement * z2;
  if (returnModel === 'gbm') {
    return [x1, x2];
  }

  const df = STUDENT_T_DEGREES_OF_FREEDOM[returnModel];
  const chiSq = sampleChiSquared(prng, df);
  const scale = Math.sqrt((df - 2) / chiSq);
  return [x1 * scale, x2 * scale];
}
