import { expect, test } from '@playwright/test';
import { parseItalianNumber } from './helpers';

test.describe('Slice 2: Performance and drawdown analytics', () => {
  test('renders all analytics readouts, nested 95%/90% Percentile Bands, and satisfies Real TWR < Nominal TWR', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realIrr = parseItalianNumber(await page.getByTestId('metric-real-irr').textContent());
    const realTwr = parseItalianNumber(await page.getByTestId('metric-real-twr').textContent());
    const nominalTwr = parseItalianNumber(
      await page.getByTestId('metric-nominal-twr').textContent(),
    );
    const maxDrawdown = parseItalianNumber(
      await page.getByTestId('metric-max-drawdown').textContent(),
    );
    const portfolioVariance = parseItalianNumber(
      await page.getByTestId('metric-portfolio-variance').textContent(),
    );
    const unrecoveredPct = parseItalianNumber(
      await page.getByTestId('metric-unrecovered-pct').textContent(),
    );

    expect(realTwr).toBeLessThan(nominalTwr);
    expect(realIrr).toBeLessThan(nominalTwr);
    expect(maxDrawdown).toBeGreaterThan(0);
    expect(portfolioVariance).toBeGreaterThan(0);
    expect(unrecoveredPct).toBeGreaterThanOrEqual(0);
    expect(unrecoveredPct).toBeLessThanOrEqual(100);

    await expect(page.getByTestId('metric-recovery-median')).not.toHaveText('—');
    await expect(page.getByTestId('metric-recovery-mean')).not.toHaveText('—');
    await expect(page.getByTestId('metric-terminal-variance')).toContainText('€²');

    // Nested 95% (base + lower + upper) and 90% (inner) stacked band areas + median line
    const areaPaths = page.getByTestId('wealth-chart').locator('svg path.recharts-area-area');
    await expect(areaPaths).toHaveCount(4);
    for (let i = 1; i < 4; i += 1) {
      const d = await areaPaths.nth(i).getAttribute('d');
      expect(d && d.length > 20).toBe(true);
    }
  });

  test('shows higher Portfolio Variance and larger Max Drawdown for 100% Stocks than 100% Bonds', async ({
    page,
  }) => {
    await page.goto('/?periods=20:100&lumpSum=100000&monthly=0&indexInflation=0&horizon=20&seed=42');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const stocksVariance = parseItalianNumber(
      await page.getByTestId('metric-portfolio-variance').textContent(),
    );
    const stocksDrawdown = parseItalianNumber(
      await page.getByTestId('metric-max-drawdown').textContent(),
    );

    await page.goto('/?periods=20:0&lumpSum=100000&monthly=0&indexInflation=0&horizon=20&seed=42');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const bondsVariance = parseItalianNumber(
      await page.getByTestId('metric-portfolio-variance').textContent(),
    );
    const bondsDrawdown = parseItalianNumber(
      await page.getByTestId('metric-max-drawdown').textContent(),
    );

    expect(stocksVariance).toBeGreaterThan(bondsVariance);
    expect(stocksDrawdown).toBeGreaterThan(bondsDrawdown);
  });
});
