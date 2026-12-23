import { expect, test } from '@playwright/test';
import { parseEurText, parseItalianNumber } from './helpers';

test.describe('Slice 4: Fat-Tailed (Student-t) Returns', () => {
  test('switches Return Model across GBM and Student-t presets, keeps variance-matched Portfolio Variance, renders chart, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const varianceLocator = page.getByTestId('metric-portfolio-variance');
    const headerSummary = page.locator('header p');

    await expect(headerSummary).toContainText('Log-Normal (GBM)');
    const gbmRealText = (await realLocator.textContent()) ?? '';
    const gbmVariance = parseItalianNumber(await varianceLocator.textContent());

    await page.getByLabel('Return Model').selectOption('student-t-mild');
    await expect(page).toHaveURL(/returnModel=student-t-mild/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Mild (ν = 10)');
    await expect(realLocator).not.toHaveText(gbmRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    const mildVariance = parseItalianNumber(await varianceLocator.textContent());
    expect(mildVariance).toBeGreaterThan(gbmVariance * 0.7);
    expect(mildVariance).toBeLessThan(gbmVariance * 1.3);

    const mildRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Return Model').selectOption('student-t-moderate');
    await expect(page).toHaveURL(/returnModel=student-t-moderate/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Moderate (ν = 5)');
    await expect(realLocator).not.toHaveText(mildRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    const moderateVariance = parseItalianNumber(await varianceLocator.textContent());
    expect(moderateVariance).toBeGreaterThan(gbmVariance * 0.7);
    expect(moderateVariance).toBeLessThan(gbmVariance * 1.3);

    const moderateRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Return Model').selectOption('student-t-severe');
    await expect(page).toHaveURL(/returnModel=student-t-severe/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Severe (ν = 3)');
    await expect(realLocator).not.toHaveText(moderateRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    const severeVarianceText = (await varianceLocator.textContent()) ?? '';
    const severeVariance = parseItalianNumber(severeVarianceText);
    expect(severeVariance).toBeGreaterThan(gbmVariance * 0.7);
    expect(severeVariance).toBeLessThan(gbmVariance * 1.3);

    const severeRealText = (await realLocator.textContent()) ?? '';
    const severeNominalText = (await nominalLocator.textContent()) ?? '';
    const severeReal = parseEurText(severeRealText);
    const severeNominal = parseEurText(severeNominalText);
    expect(severeReal).toBeGreaterThan(0);
    expect(severeNominal).toBeGreaterThan(severeReal);

    // Recharts renders nested 95%/90% bands and median line cleanly under Severe tails
    const wealthChart = page.getByTestId('wealth-chart');
    const areaPaths = wealthChart.locator('svg path.recharts-area-area');
    await expect(areaPaths).toHaveCount(4);
    const medianPath = await wealthChart.locator('svg path.recharts-line-curve').first().getAttribute('d');
    expect(medianPath && medianPath.length > 20).toBe(true);

    // Reload reproduces identical state and simulation outputs
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Return Model')).toHaveValue('student-t-severe');
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Severe (ν = 3)');
    await expect(realLocator).toHaveText(severeRealText);
    await expect(nominalLocator).toHaveText(severeNominalText);
    await expect(varianceLocator).toHaveText(severeVarianceText);
  });
});
