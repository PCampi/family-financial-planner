import { expect, test } from '@playwright/test';

function parseEurText(text: string | null): number {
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

test.describe('Tracer bullet end-to-end flow', () => {
  test('executes real Web Worker simulation, renders Recharts fan chart, and satisfies inflation invariant', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realText = await page.getByTestId('terminal-real-median').textContent();
    const nominalText = await page.getByTestId('terminal-nominal-median').textContent();
    const realMedian = parseEurText(realText);
    const nominalMedian = parseEurText(nominalText);

    expect(realMedian).toBeGreaterThan(0);
    expect(nominalMedian).toBeGreaterThan(realMedian);

    // Recharts renders both the median line curve and the 90% percentile band area curve
    const medianLine = page.locator('svg path.recharts-line-curve').first();
    await expect(medianLine).toBeVisible();
    const linePath = await medianLine.getAttribute('d');
    expect(linePath && linePath.length > 20).toBe(true);

    const bandArea = page.locator('svg path.recharts-area-area').nth(1);
    await expect(bandArea).toBeVisible();
    const areaPath = await bandArea.getAttribute('d');
    expect(areaPath && areaPath.length > 20).toBe(true);
  });

  test('scales terminal Net Liquidatable Wealth linearly when doubling Initial Lump Sum', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const baseRealText = (await realLocator.textContent()) ?? '';
    const baseReal = parseEurText(baseRealText);
    const baseNominal = parseEurText(await nominalLocator.textContent());

    await page.getByLabel('Initial Lump Sum (EUR)').fill('200000');

    await expect(page).toHaveURL(/lumpSum=200000/);
    await expect(realLocator).not.toHaveText(baseRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const doubledReal = parseEurText(await realLocator.textContent());
    const doubledNominal = parseEurText(await nominalLocator.textContent());

    expect(Math.abs(doubledReal - baseReal * 2)).toBeLessThanOrEqual(2);
    expect(Math.abs(doubledNominal - baseNominal * 2)).toBeLessThanOrEqual(2);
  });

  test('persists edited scenario in URL query parameters and reproduces identical results after reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const initialRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Target Allocation (Stocks %)').fill('80');
    await page.getByLabel('Initial Lump Sum (EUR)').fill('150000');
    await page.getByLabel('Time Horizon (Years)').fill('15');

    await expect(page).toHaveURL(/stocks=80/);
    await expect(page).toHaveURL(/lumpSum=150000/);
    await expect(page).toHaveURL(/horizon=15/);
    await expect(realLocator).not.toHaveText(initialRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realBeforeReload = await realLocator.textContent();
    const nominalBeforeReload = await nominalLocator.textContent();

    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await expect(page.getByLabel('Target Allocation (Stocks %)')).toHaveValue('80');
    await expect(page.getByLabel('Initial Lump Sum (EUR)')).toHaveValue('150000');
    await expect(page.getByLabel('Time Horizon (Years)')).toHaveValue('15');
    await expect(realLocator).toHaveText(realBeforeReload ?? '');
    await expect(nominalLocator).toHaveText(nominalBeforeReload ?? '');
  });

  test('renders unique Y-axis tick labels without duplicate 0/1k rounding collisions for small Lump Sum scenarios', async ({
    page,
  }) => {
    for (const url of [
      '/?stocks=60&lumpSum=1000&horizon=1&seed=42',
      '/?stocks=60&lumpSum=1000&horizon=20&seed=42',
    ]) {
      await page.goto(url);
      await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

      const yTickLocator = page.locator('svg .recharts-yAxis-tick-labels text');
      await expect(yTickLocator.first()).toBeVisible();

      const yTicks = await yTickLocator.allTextContents();
      expect(yTicks.length).toBeGreaterThanOrEqual(3);
      expect(new Set(yTicks).size).toBe(yTicks.length);
      expect(yTicks[0]?.replace(/\s+/g, ' ')).toBe('0 €');
    }
  });
});
