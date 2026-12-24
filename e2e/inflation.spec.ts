import { expect, test } from '@playwright/test';
import { MARKET_ASSUMPTIONS_CARD, getCollapsibleCard, parseEurText } from './helpers';

test.describe('Slice 5: Stochastic Fat-Tailed Inflation', () => {
  test('toggles Inflation Model, edits Inflation Volatility, updates URL and chart, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const marketCard = getCollapsibleCard(page, MARKET_ASSUMPTIONS_CARD);

    await expect(marketCard.summary).toContainText('Constant Inflation (2%)');
    await expect(marketCard.customized).toHaveCount(0);
    const constantRealText = (await realLocator.textContent()) ?? '';

    await marketCard.setExpanded(true);
    const volInput = page.getByLabel('Inflation Volatility (%)');
    await expect(volInput).toBeDisabled();

    await page.getByLabel('Inflation Model').selectOption('stochastic-t');
    await expect(volInput).toBeEnabled();
    await expect(page).toHaveURL(/inflationModel=stochastic-t/);
    await expect(page).toHaveURL(/inflationVol=1\.5/);
    await expect(marketCard.customized).toBeVisible();
    await expect(realLocator).not.toHaveText(constantRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await marketCard.setExpanded(false);
    await expect(marketCard.summary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 1.5%)');
    await marketCard.setExpanded(true);

    const baseStochRealText = (await realLocator.textContent()) ?? '';

    await volInput.fill('3.5');
    await expect(page).toHaveURL(/inflationVol=3\.5/);
    await expect(realLocator).not.toHaveText(baseStochRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await marketCard.setExpanded(false);
    await expect(marketCard.summary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 3.5%)');
    await expect(marketCard.customized).toBeVisible();

    const highVolRealText = (await realLocator.textContent()) ?? '';
    const highVolNominalText = (await nominalLocator.textContent()) ?? '';
    expect(parseEurText(highVolRealText)).toBeGreaterThan(0);
    expect(parseEurText(highVolNominalText)).toBeGreaterThan(parseEurText(highVolRealText));

    // Recharts renders nested 95%/90% bands and median line cleanly under stochastic inflation
    const wealthChart = page.getByTestId('wealth-chart');
    await expect(wealthChart.locator('svg path.recharts-area-area')).toHaveCount(4);
    const medianPath = await wealthChart.locator('svg path.recharts-line-curve').first().getAttribute('d');
    expect(medianPath && medianPath.length > 20).toBe(true);

    // Reload reproduces identical state and outputs (Tier 2 starts collapsed with Customized pill & summary)
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(marketCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(marketCard.customized).toBeVisible();
    await expect(marketCard.summary).toContainText('Stochastic Fat-Tailed Inflation (2%, σ = 3.5%)');
    await expect(realLocator).toHaveText(highVolRealText);
    await expect(nominalLocator).toHaveText(highVolNominalText);

    await marketCard.setExpanded(true);
    await expect(page.getByLabel('Inflation Model')).toHaveValue('stochastic-t');
    await expect(volInput).toBeEnabled();
    await expect(volInput).toHaveValue('3.5');
  });
});
