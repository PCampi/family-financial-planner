import { expect, test } from '@playwright/test';
import { parseEurText, parseItalianNumber } from './helpers';

test.describe('Slice 6: Market assumptions, Bonds tax toggle, scale, and UI polish', () => {
  test('taxes 100% Corporate Bonds (26%) more heavily than Government Bonds (12.5%)', async ({
    page,
  }) => {
    await page.goto(
      '/?periods=10:0&lumpSum=100000&bondsRet=5&bondsVol=0&inflation=0&horizon=10&bondsTax=government&paths=5000&seed=42',
    );
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const headerSummary = page.locator('header p');
    await expect(headerSummary).toContainText('Gov Bonds 12.5%');

    const govRealText = (await realLocator.textContent()) ?? '';
    const govReal = parseEurText(govRealText);

    await page.getByLabel('Bonds Tax Regime').selectOption('corporate');
    await expect(page).toHaveURL(/bondsTax=corporate/);
    await expect(headerSummary).toContainText('Corp Bonds 26%');
    await expect(realLocator).not.toHaveText(govRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const corpReal = parseEurText(await realLocator.textContent());
    expect(corpReal).toBeGreaterThan(0);
    expect(corpReal).toBeLessThan(govReal);
  });

  test('applies Asset Correlation, Inflation Rate, 25,000-path scale, reload persistence, and Reset Defaults', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const varianceLocator = page.getByTestId('metric-portfolio-variance');
    const headerSummary = page.locator('header p');

    await expect(headerSummary).toContainText('5.000 paths');
    const baseVarianceText = (await varianceLocator.textContent()) ?? '';
    const baseVariance = parseItalianNumber(baseVarianceText);

    // Increasing positive Asset Correlation increases Portfolio Variance
    await page.getByLabel('Asset Correlation').fill('0.6');
    await expect(page).toHaveURL(/corr=0\.6/);
    await expect(varianceLocator).not.toHaveText(baseVarianceText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    expect(parseItalianNumber(await varianceLocator.textContent())).toBeGreaterThan(baseVariance);

    // Increasing Inflation Rate lowers Real Wealth
    const preInflationRealText = (await realLocator.textContent()) ?? '';
    const preInflationReal = parseEurText(preInflationRealText);
    await page.getByLabel('Inflation Rate (%)').fill('5');
    await expect(page).toHaveURL(/inflation=5/);
    await expect(headerSummary).toContainText('Constant Inflation (5%)');
    await expect(realLocator).not.toHaveText(preInflationRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    expect(parseEurText(await realLocator.textContent())).toBeLessThan(preInflationReal);

    // Scaling to 25,000 paths runs cleanly off the main thread and persists across reload
    await page.getByLabel('Simulation Paths').fill('25000');
    await expect(page).toHaveURL(/paths=25000/);
    await expect(headerSummary).toContainText('25.000 paths');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const highScaleRealText = (await realLocator.textContent()) ?? '';
    expect(parseEurText(highScaleRealText)).toBeGreaterThan(0);
    await expect(page.getByTestId('wealth-chart').locator('svg path.recharts-area-area')).toHaveCount(4);

    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Asset Correlation')).toHaveValue('0.6');
    await expect(page.getByLabel('Inflation Rate (%)')).toHaveValue('5');
    await expect(page.getByLabel('Simulation Paths')).toHaveValue('25000');
    await expect(realLocator).toHaveText(highScaleRealText);

    // Reset Defaults restores baseline scenario
    await page.getByRole('button', { name: 'Reset Defaults' }).click();
    await expect(page).toHaveURL(/corr=0/);
    await expect(page).toHaveURL(/inflation=2/);
    await expect(page).toHaveURL(/paths=5000/);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(headerSummary).toContainText('5.000 paths');
    await expect(headerSummary).toContainText('Constant Inflation (2%)');
  });
});
