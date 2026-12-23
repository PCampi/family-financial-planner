import { expect, test } from '@playwright/test';
import { parseEurText } from './helpers';

test.describe('Slice 5: Stochastic Fat-Tailed Inflation', () => {
  test('toggles Inflation Model, edits Inflation Volatility, updates URL and chart, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const headerSummary = page.locator('header p');
    const volInput = page.getByLabel('Inflation Volatility (%)');

    await expect(headerSummary).toContainText('Constant Inflation (2%)');
    await expect(volInput).toBeDisabled();
    const constantRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Inflation Model').selectOption('stochastic-t');
    await expect(volInput).toBeEnabled();
    await expect(page).toHaveURL(/inflationModel=stochastic-t/);
    await expect(page).toHaveURL(/inflationVol=1\.5/);
    await expect(headerSummary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 1.5%)');
    await expect(realLocator).not.toHaveText(constantRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const baseStochRealText = (await realLocator.textContent()) ?? '';

    await volInput.fill('3.5');
    await expect(page).toHaveURL(/inflationVol=3\.5/);
    await expect(headerSummary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 3.5%)');
    await expect(realLocator).not.toHaveText(baseStochRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const highVolRealText = (await realLocator.textContent()) ?? '';
    const highVolNominalText = (await nominalLocator.textContent()) ?? '';
    expect(parseEurText(highVolRealText)).toBeGreaterThan(0);
    expect(parseEurText(highVolNominalText)).toBeGreaterThan(parseEurText(highVolRealText));

    // Recharts renders nested 95%/90% bands and median line cleanly under stochastic inflation
    const wealthChart = page.getByTestId('wealth-chart');
    await expect(wealthChart.locator('svg path.recharts-area-area')).toHaveCount(4);
    const medianPath = await wealthChart.locator('svg path.recharts-line-curve').first().getAttribute('d');
    expect(medianPath && medianPath.length > 20).toBe(true);

    // Reload reproduces identical state and outputs
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Inflation Model')).toHaveValue('stochastic-t');
    await expect(volInput).toBeEnabled();
    await expect(volInput).toHaveValue('3.5');
    await expect(headerSummary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 3.5%)');
    await expect(realLocator).toHaveText(highVolRealText);
    await expect(nominalLocator).toHaveText(highVolNominalText);
  });
});
