import { expect, test } from '@playwright/test';
import { parseEurText, parseItalianNumber } from './helpers';

test.describe('Slice 7: Multi-Period Allocation Schedule & Allocation-over-Time Chart', () => {
  test('adds, edits, and deletes Allocation Periods, enforces Time Horizon floor, toggles Period-Boundary Rebalance, renders AllocationChart, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const headerSummary = page.locator('header p');
    const wealthChart = page.getByTestId('wealth-chart');
    const allocationChart = page.getByTestId('allocation-chart');

    // Header subtitle includes single-period allocation and horizon
    await expect(headerSummary).toContainText('60/40 (20 yrs)');

    // WealthChart and AllocationChart render below controls and above numeric results; WealthChart stays clean with no overlay
    await expect(allocationChart).toBeVisible();
    await expect(wealthChart.locator('svg path.recharts-area-area')).toHaveCount(4);
    await expect(wealthChart.locator('svg path.recharts-line-curve')).toHaveCount(1);
    await expect(allocationChart.locator('svg path.recharts-area-area')).toHaveCount(2);
    await expect(allocationChart.locator('svg path.recharts-line-curve')).toHaveCount(1);

    const resetBox = await page.getByRole('button', { name: 'Reset Defaults' }).boundingBox();
    const yourPlanBox = await page.getByTestId('your-plan-card').boundingBox();
    const marketCardBox = await page.getByTestId('market-assumptions-card').boundingBox();
    const engineCardBox = await page.getByTestId('simulation-engine-card').boundingBox();
    const wealthChartBox = await wealthChart.boundingBox();
    const allocationChartBox = await allocationChart.boundingBox();
    const terminalRealBox = await page.getByTestId('terminal-real-median').boundingBox();
    const realIrrBox = await page.getByTestId('metric-real-irr').boundingBox();
    expect(
      resetBox &&
        yourPlanBox &&
        marketCardBox &&
        engineCardBox &&
        wealthChartBox &&
        allocationChartBox &&
        terminalRealBox &&
        realIrrBox,
    ).toBeTruthy();
    expect(yourPlanBox!.y).toBeGreaterThan(resetBox!.y);
    expect(marketCardBox!.y).toBeGreaterThan(yourPlanBox!.y);
    expect(engineCardBox!.y).toBeGreaterThan(marketCardBox!.y);
    expect(wealthChartBox!.y).toBeGreaterThan(engineCardBox!.y);
    expect(allocationChartBox!.y).toBeGreaterThan(wealthChartBox!.y);
    expect(terminalRealBox!.y).toBeGreaterThan(allocationChartBox!.y);
    expect(realIrrBox!.y).toBeGreaterThan(terminalRealBox!.y);

    // Add second and third periods
    await page.getByRole('button', { name: '+ Add Allocation Period' }).click();
    await expect(page.getByTestId('allocation-period-2')).toBeVisible();
    await expect(page).toHaveURL(/periods=10%3A60%2C20%3A40/);
    await expect(headerSummary).toContainText('60/40 (Y1–10) → 40/60 (Y11–20)');

    await page.getByRole('button', { name: '+ Add Allocation Period' }).click();
    await expect(page.getByTestId('allocation-period-3')).toBeVisible();
    await expect(page).toHaveURL(/periods=10%3A60%2C15%3A40%2C20%3A20/);

    // Delete middle period -> merges Y11-15 into Period 1 (Y1-15)
    await page.getByRole('button', { name: 'Delete Period 2' }).click();
    await expect(page.getByTestId('allocation-period-3')).toHaveCount(0);
    await expect(page).toHaveURL(/periods=15%3A60%2C20%3A20/);
    await expect(headerSummary).toContainText('60/40 (Y1–15) → 20/80 (Y16–20)');

    // Edit Period 1 Stocks % to 90% and Period 2 Stocks % to 10%, and extend horizon to 25
    await page.getByLabel('Period 1 Target Allocation (Stocks %)').fill('90');
    await page.getByLabel('Period 2 Target Allocation (Stocks %)').fill('10');
    await page.getByLabel('Time Horizon (Years)').fill('25');
    await expect(page).toHaveURL(/periods=15%3A90%2C25%3A10/);
    await expect(page).toHaveURL(/horizon=25/);
    await expect(headerSummary).toContainText('90/10 (Y1–15) → 10/90 (Y16–25)');

    // Attempting to shrink Time Horizon below Period 2 startYear (16) floors at 16 on blur
    const horizonInput = page.getByLabel('Time Horizon (Years)');
    await horizonInput.fill('8');
    await horizonInput.blur();
    await expect(horizonInput).toHaveValue('16');
    await expect(page).toHaveURL(/periods=15%3A90%2C16%3A10/);

    // Expand back to 25 years to observe a strong Period-Boundary Rebalance impact under Buy-and-Hold
    await horizonInput.fill('25');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const boundaryToggle = page.getByLabel('Rebalance on period change');
    const varianceLocator = page.getByTestId('metric-portfolio-variance');
    const realLocator = page.getByTestId('terminal-real-median');

    await expect(boundaryToggle).toBeEnabled();
    await expect(boundaryToggle).toBeChecked();
    const onVarianceText = (await varianceLocator.textContent()) ?? '';
    const onVariance = parseItalianNumber(onVarianceText);

    // Turning Period-Boundary Rebalance OFF under Buy-and-Hold + 0 DCA keeps high equity exposure -> higher variance
    await boundaryToggle.uncheck();
    await expect(page).toHaveURL(/rebalanceOnPeriodChange=0/);
    await expect(varianceLocator).not.toHaveText(onVarianceText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    const offVariance = parseItalianNumber(await varianceLocator.textContent());
    expect(offVariance).toBeGreaterThan(onVariance);

    const realBeforeReload = (await realLocator.textContent()) ?? '';
    expect(parseEurText(realBeforeReload)).toBeGreaterThan(0);

    // Reload reproduces identical multi-period schedule and outputs
    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Period 1 Target Allocation (Stocks %)')).toHaveValue('90');
    await expect(page.getByLabel('Period 2 Target Allocation (Stocks %)')).toHaveValue('10');
    await expect(page.getByLabel('Rebalance on period change')).not.toBeChecked();
    await expect(realLocator).toHaveText(realBeforeReload);

    // Under Annual rebalancing, boundary rebalance is automatically checked and disabled
    await page.getByLabel('Rebalancing').selectOption('annual');
    await expect(page.getByLabel('Rebalance on period change')).toBeDisabled();
    await expect(page.getByLabel('Rebalance on period change')).toBeChecked();

    // Reset Defaults restores single-period 60/40 schedule
    await page.getByRole('button', { name: 'Reset Defaults' }).click();
    await expect(page.getByTestId('allocation-period-2')).toHaveCount(0);
    await expect(page).toHaveURL(/periods=20%3A60/);
    await expect(page).toHaveURL(/rebalanceOnPeriodChange=1/);
    await expect(headerSummary).toContainText('60/40 (20 yrs)');
  });
});
