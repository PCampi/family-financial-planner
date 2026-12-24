import { expect, test } from '@playwright/test';
import { parseEurText } from './helpers';

test.describe('Slice 1: Dollar-Cost Averaging (DCA)', () => {
  test('increases terminal Real Wealth with monthly contributions and further with inflation indexing', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const indexCheckbox = page.getByLabel('Index Contributions to Inflation');
    await expect(indexCheckbox).toBeDisabled();

    const lumpSumOnlyText = (await realLocator.textContent()) ?? '';
    const lumpSumOnlyReal = parseEurText(lumpSumOnlyText);

    await page.getByLabel('Monthly Contribution (EUR)').fill('500');
    await expect(indexCheckbox).toBeEnabled();
    await expect(page).toHaveURL(/monthly=500/);
    await expect(realLocator).not.toHaveText(lumpSumOnlyText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const fixedDcaText = (await realLocator.textContent()) ?? '';
    const fixedDcaReal = parseEurText(fixedDcaText);
    expect(fixedDcaReal).toBeGreaterThan(lumpSumOnlyReal);

    await indexCheckbox.check();
    await expect(page).toHaveURL(/indexInflation=1/);
    await expect(realLocator).not.toHaveText(fixedDcaText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const indexedDcaReal = parseEurText(await realLocator.textContent());
    expect(indexedDcaReal).toBeGreaterThan(fixedDcaReal);
  });

  test('supports pure DCA from 0 EUR lump sum, renders unique Italian Y-axis ticks, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/?periods=10:60&lumpSum=0&monthly=500&indexInflation=1&horizon=10&seed=42');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');

    const realBefore = await realLocator.textContent();
    const nominalBefore = await nominalLocator.textContent();
    expect(parseEurText(realBefore)).toBeGreaterThan(0);
    expect(parseEurText(nominalBefore)).toBeGreaterThan(parseEurText(realBefore));

    const yTickLocator = page.getByTestId('wealth-chart').locator('svg .recharts-yAxis-tick-labels text');
    await expect(yTickLocator.first()).toBeVisible();
    const yTicks = await yTickLocator.allTextContents();
    expect(yTicks.length).toBeGreaterThanOrEqual(3);
    expect(new Set(yTicks).size).toBe(yTicks.length);
    expect(yTicks[0]?.replace(/\s+/g, ' ')).toBe('0 €');

    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await expect(page.getByLabel('Initial Lump Sum (EUR)')).toHaveValue('0');
    await expect(page.getByLabel('Monthly Contribution (EUR)')).toHaveValue('500');
    await expect(page.getByLabel('Index Contributions to Inflation')).toBeChecked();
    await expect(realLocator).toHaveText(realBefore ?? '');
    await expect(nominalLocator).toHaveText(nominalBefore ?? '');
  });
});
