import { expect, test } from '@playwright/test';
import {
  MARKET_ASSUMPTIONS_CARD,
  SIMULATION_ENGINE_CARD,
  getCollapsibleCard,
} from './helpers';

test.describe('UI Polish: Semantic Control Clusters', () => {
  test('starts Tier 2 cards collapsed with live summaries on default and customized URL loads', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const marketCard = getCollapsibleCard(page, MARKET_ASSUMPTIONS_CARD);
    const engineCard = getCollapsibleCard(page, SIMULATION_ENGINE_CARD);

    await expect(page.getByTestId('your-plan-card')).toBeVisible();
    await expect(page.locator('header p')).toHaveText(
      '60/40 (20 yrs) · Lump Sum · Buy-and-Hold · Gov Bonds 12.5%',
    );

    await expect(marketCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(
      marketCard.section.getByRole('heading', {
        name: 'Market & Inflation Assumptions',
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator('#market-assumptions-panel')).toBeHidden();
    await expect(marketCard.summary).toHaveText(
      'Stocks 7%/16% · Bonds 3%/5% · ρ 0 · Log-Normal (GBM) · Constant Inflation (2%)',
    );
    await expect(marketCard.customized).toHaveCount(0);
    await expect(page.getByLabel('Return Model')).toHaveCount(0);

    await expect(engineCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(
      engineCard.section.getByRole('heading', {
        name: 'Simulation Engine',
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator('#simulation-engine-panel')).toBeHidden();
    await expect(engineCard.summary).toHaveText('5.000 paths');
    await expect(engineCard.customized).toHaveCount(0);
    await expect(page.getByLabel('Simulation Paths')).toHaveCount(0);

    // Loading a URL with customized Tier 2 values still starts both cards collapsed with Customized pills
    await page.goto('/?stocksRet=8&paths=10000&seed=42');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await expect(marketCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(marketCard.customized).toBeVisible();
    await expect(marketCard.summary).toContainText('Stocks 8%/16%');

    await expect(engineCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(engineCard.customized).toBeVisible();
    await expect(engineCard.summary).toHaveText('10.000 paths');
  });

  test('hides inline summary while a Tier 2 card is expanded and restores it when collapsed', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const marketCard = getCollapsibleCard(page, MARKET_ASSUMPTIONS_CARD);
    const engineCard = getCollapsibleCard(page, SIMULATION_ENGINE_CARD);

    await marketCard.setExpanded(true);
    await expect(marketCard.summary).toHaveCount(0);
    await expect(
      marketCard.section.getByRole('heading', { name: 'Asset Classes', exact: true }),
    ).toBeVisible();
    await expect(
      marketCard.section.getByRole('heading', { name: 'Return Dynamics', exact: true }),
    ).toBeVisible();
    await expect(
      marketCard.section.getByRole('heading', { name: 'Inflation', exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('Stocks Expected Return (%)')).toBeVisible();
    await expect(page.getByLabel('Return Model')).toBeVisible();
    await expect(page.getByLabel('Inflation Rate (%)')).toBeVisible();

    await marketCard.setExpanded(false);
    await expect(marketCard.summary).toBeVisible();
    await expect(page.getByLabel('Stocks Expected Return (%)')).toHaveCount(0);

    await engineCard.setExpanded(true);
    await expect(engineCard.summary).toHaveCount(0);
    await expect(page.getByLabel('Simulation Paths')).toBeVisible();

    await engineCard.setExpanded(false);
    await expect(engineCard.summary).toBeVisible();
    await expect(page.getByLabel('Simulation Paths')).toHaveCount(0);
  });

  test('disables Index Contributions to Inflation at 0 monthly contribution while preserving its checked state', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const monthlyInput = page.getByLabel('Monthly Contribution (EUR)');
    const indexCheckbox = page.getByLabel('Index Contributions to Inflation');
    const hint = page.getByText('Applies to recurring monthly deposits');

    await expect(monthlyInput).toHaveValue('0');
    await expect(indexCheckbox).toBeDisabled();
    await expect(indexCheckbox).not.toBeChecked();
    await expect(hint).toBeVisible();

    await monthlyInput.fill('500');
    await expect(indexCheckbox).toBeEnabled();
    await expect(hint).toHaveCount(0);

    await indexCheckbox.check();
    await expect(indexCheckbox).toBeChecked();
    await expect(page).toHaveURL(/indexInflation=1/);

    await monthlyInput.fill('0');
    await expect(indexCheckbox).toBeDisabled();
    await expect(indexCheckbox).toBeChecked();
    await expect(hint).toBeVisible();
    await expect(page).toHaveURL(/indexInflation=1/);

    await monthlyInput.fill('250');
    await expect(indexCheckbox).toBeEnabled();
    await expect(indexCheckbox).toBeChecked();
  });

  test('Reset Defaults in page header resets values and clears Customized pills without changing Tier 2 open state', async ({
    page,
  }) => {
    await page.goto('/?stocksRet=8&paths=10000&lumpSum=250000&seed=42');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const marketCard = getCollapsibleCard(page, MARKET_ASSUMPTIONS_CARD);
    const engineCard = getCollapsibleCard(page, SIMULATION_ENGINE_CARD);

    // Leave Market & Inflation Assumptions open and Simulation Engine closed before resetting
    await marketCard.setExpanded(true);
    await expect(engineCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(marketCard.customized).toBeVisible();
    await expect(engineCard.customized).toBeVisible();

    await page.locator('header').getByRole('button', { name: 'Reset Defaults' }).click();
    await expect(page).toHaveURL(/stocksRet=7/);
    await expect(page).toHaveURL(/paths=5000/);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    await expect(marketCard.toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(engineCard.toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(marketCard.customized).toHaveCount(0);
    await expect(engineCard.customized).toHaveCount(0);

    await expect(page.getByLabel('Initial Lump Sum (EUR)')).toHaveValue('100000');
    await expect(page.getByLabel('Stocks Expected Return (%)')).toHaveValue('7');
    await expect(engineCard.summary).toHaveText('5.000 paths');
  });
});
