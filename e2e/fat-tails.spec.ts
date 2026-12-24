import { expect, test } from '@playwright/test';
import {
  MARKET_ASSUMPTIONS_CARD,
  getCollapsibleCard,
  parseEurText,
  parseItalianNumber,
} from './helpers';

test.describe('Slice 4: Fat-Tailed (Student-t) Returns', () => {
  test('switches Return Model across GBM and Student-t presets, keeps variance-matched Portfolio Variance, renders chart, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const nominalLocator = page.getByTestId('terminal-nominal-median');
    const varianceLocator = page.getByTestId('metric-portfolio-variance');
    const marketCard = getCollapsibleCard(page, MARKET_ASSUMPTIONS_CARD);

    await expect(marketCard.summary).toContainText('Log-Normal (GBM)');
    await expect(marketCard.customized).toHaveCount(0);
    const gbmRealText = (await realLocator.textContent()) ?? '';
    const gbmVariance = parseItalianNumber(await varianceLocator.textContent());

    await marketCard.setExpanded(true);

    const presets = [
      {
        value: 'student-t-mild',
        urlPattern: /returnModel=student-t-mild/,
        summaryText: 'Fat-Tailed (Student-t) — Mild (ν = 10)',
      },
      {
        value: 'student-t-moderate',
        urlPattern: /returnModel=student-t-moderate/,
        summaryText: 'Fat-Tailed (Student-t) — Moderate (ν = 5)',
      },
      {
        value: 'student-t-severe',
        urlPattern: /returnModel=student-t-severe/,
        summaryText: 'Fat-Tailed (Student-t) — Severe (ν = 3)',
      },
    ] as const;

    let previousRealText = gbmRealText;
    let severeVarianceText = '';

    for (const preset of presets) {
      await page.getByLabel('Return Model').selectOption(preset.value);
      await expect(page).toHaveURL(preset.urlPattern);
      await expect(marketCard.customized).toBeVisible();
      await expect(realLocator).not.toHaveText(previousRealText);
      await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

      const varianceText = (await varianceLocator.textContent()) ?? '';
      const variance = parseItalianNumber(varianceText);
      expect(variance).toBeGreaterThan(gbmVariance * 0.7);
      expect(variance).toBeLessThan(gbmVariance * 1.3);

      previousRealText = (await realLocator.textContent()) ?? '';
      severeVarianceText = varianceText;

      await marketCard.setExpanded(false);
      await expect(marketCard.summary).toContainText(preset.summaryText);
      await expect(marketCard.customized).toBeVisible();
      if (preset.value !== 'student-t-severe') {
        await marketCard.setExpanded(true);
      }
    }

    const severeRealText = previousRealText;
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

    // Reload reproduces identical state and simulation outputs (Tier 2 starts collapsed with Customized pill & summary)
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(marketCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(marketCard.customized).toBeVisible();
    await expect(marketCard.summary).toContainText('Fat-Tailed (Student-t) — Severe (ν = 3)');
    await expect(realLocator).toHaveText(severeRealText);
    await expect(nominalLocator).toHaveText(severeNominalText);
    await expect(varianceLocator).toHaveText(severeVarianceText);

    await marketCard.setExpanded(true);
    await expect(page.getByLabel('Return Model')).toHaveValue('student-t-severe');
  });
});
