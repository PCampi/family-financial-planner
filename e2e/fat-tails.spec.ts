import { expect, test } from '@playwright/test';
import { parseEurText } from './helpers';

test.describe('Slice 4: Fat-Tailed (Student-t) Returns', () => {
  test('switches Return Model across GBM and Student-t presets, preserves Portfolio Variance, renders chart, and persists across reload', async ({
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
    const gbmVarianceText = (await varianceLocator.textContent()) ?? '';

    await page.getByLabel('Return Model').selectOption('student-t-mild');
    await expect(page).toHaveURL(/returnModel=student-t-mild/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Mild (ν = 10)');
    await expect(realLocator).not.toHaveText(gbmRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(varianceLocator).toHaveText(gbmVarianceText);

    const mildRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Return Model').selectOption('student-t-moderate');
    await expect(page).toHaveURL(/returnModel=student-t-moderate/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Moderate (ν = 5)');
    await expect(realLocator).not.toHaveText(mildRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(varianceLocator).toHaveText(gbmVarianceText);

    const moderateRealText = (await realLocator.textContent()) ?? '';

    await page.getByLabel('Return Model').selectOption('student-t-severe');
    await expect(page).toHaveURL(/returnModel=student-t-severe/);
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Severe (ν = 3)');
    await expect(realLocator).not.toHaveText(moderateRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(varianceLocator).toHaveText(gbmVarianceText);

    const severeRealText = (await realLocator.textContent()) ?? '';
    const severeNominalText = (await nominalLocator.textContent()) ?? '';
    const severeReal = parseEurText(severeRealText);
    const severeNominal = parseEurText(severeNominalText);
    expect(severeReal).toBeGreaterThan(0);
    expect(severeNominal).toBeGreaterThan(severeReal);

    // Recharts renders nested 95%/90% bands and median line cleanly under Severe tails
    const areaPaths = page.locator('svg path.recharts-area-area');
    await expect(areaPaths).toHaveCount(4);
    const medianPath = await page.locator('svg path.recharts-line-curve').first().getAttribute('d');
    expect(medianPath && medianPath.length > 20).toBe(true);

    // Reload reproduces identical state and simulation outputs
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Return Model')).toHaveValue('student-t-severe');
    await expect(headerSummary).toContainText('Fat-Tailed (Student-t) — Severe (ν = 3)');
    await expect(realLocator).toHaveText(severeRealText);
    await expect(nominalLocator).toHaveText(severeNominalText);
    await expect(varianceLocator).toHaveText(gbmVarianceText);
  });
});
