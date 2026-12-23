import { expect, test } from '@playwright/test';
import { parseEurText, parseItalianNumber } from './helpers';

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

    const parseRecovery = (text: string | null): number =>
      text?.trim() === 'Unrecovered' ? Number.POSITIVE_INFINITY : parseItalianNumber(text);

    await expect(page.getByText('Time to Recovery — Median (All Paths)')).toBeVisible();
    await expect(page.getByTestId('metric-recovery-median')).not.toHaveText('—');
    await expect(page.getByTestId('metric-recovery-p90')).not.toHaveText('—');
    await expect(page.getByTestId('metric-recovery-p95')).not.toHaveText('—');
    await expect(page.getByTestId('metric-recovery-mean')).not.toHaveText('—');
    await expect(page.getByTestId('metric-terminal-variance')).toContainText('€²');

    const terminalReal = parseEurText(await page.getByTestId('terminal-real-median').textContent());
    const terminalNominal = parseEurText(
      await page.getByTestId('terminal-nominal-median').textContent(),
    );
    expect(terminalNominal).toBeGreaterThan(terminalReal);

    const recoveryMedian = parseRecovery(
      await page.getByTestId('metric-recovery-median').textContent(),
    );
    const recoveryP90 = parseRecovery(await page.getByTestId('metric-recovery-p90').textContent());
    const recoveryP95 = parseRecovery(await page.getByTestId('metric-recovery-p95').textContent());
    expect(recoveryP90).toBeGreaterThanOrEqual(recoveryMedian);
    expect(recoveryP95).toBeGreaterThanOrEqual(recoveryP90);

    // Priority 2×2 cards (Terminal Wealth, Max Drawdown / Time to Recovery, % Unrecovered) render below charts and above secondary analytics
    const allocationChartBox = await page.getByTestId('allocation-chart').boundingBox();
    const terminalRealBox = await page.getByTestId('terminal-real-median').boundingBox();
    const terminalNominalBox = await page.getByTestId('terminal-nominal-median').boundingBox();
    const maxDrawdownBox = await page.getByTestId('metric-max-drawdown').boundingBox();
    const recoveryMedianBox = await page.getByTestId('metric-recovery-median').boundingBox();
    const unrecoveredBox = await page.getByTestId('metric-unrecovered-pct').boundingBox();
    const realIrrBox = await page.getByTestId('metric-real-irr').boundingBox();
    const recoveryMeanBox = await page.getByTestId('metric-recovery-mean').boundingBox();
    expect(
      allocationChartBox &&
        terminalRealBox &&
        terminalNominalBox &&
        maxDrawdownBox &&
        recoveryMedianBox &&
        unrecoveredBox &&
        realIrrBox &&
        recoveryMeanBox,
    ).toBeTruthy();
    expect(terminalRealBox!.y).toBeGreaterThan(allocationChartBox!.y);
    expect(terminalNominalBox!.y).toBeGreaterThan(terminalRealBox!.y);
    expect(maxDrawdownBox!.x).toBeGreaterThan(terminalRealBox!.x);
    expect(recoveryMedianBox!.y).toBeGreaterThan(terminalRealBox!.y);
    expect(unrecoveredBox!.x).toBeGreaterThan(recoveryMedianBox!.x);
    expect(unrecoveredBox!.y).toBeGreaterThan(maxDrawdownBox!.y);
    expect(realIrrBox!.y).toBeGreaterThan(recoveryMedianBox!.y);
    expect(realIrrBox!.y).toBeGreaterThan(unrecoveredBox!.y);
    expect(recoveryMeanBox!.y).toBeGreaterThan(unrecoveredBox!.y);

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
