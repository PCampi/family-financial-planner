import { expect, test } from '@playwright/test';
import { parseEurText } from './helpers';

test.describe('Slice 3: Cash-Flow-First Rebalancing', () => {
  test('switches between Buy-and-Hold, Annual, and Monthly rebalancing, updates URL, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const realLocator = page.getByTestId('terminal-real-median');
    const buyHoldRealText = (await realLocator.textContent()) ?? '';
    const buyHoldReal = parseEurText(buyHoldRealText);

    await page.getByLabel('Rebalancing').selectOption('annual');
    await expect(page).toHaveURL(/rebalance=annual/);
    await expect(realLocator).not.toHaveText(buyHoldRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const annualRealText = (await realLocator.textContent()) ?? '';
    const annualReal = parseEurText(annualRealText);
    expect(annualReal).not.toBe(buyHoldReal);

    await page.getByLabel('Rebalancing').selectOption('monthly');
    await expect(page).toHaveURL(/rebalance=monthly/);
    await expect(realLocator).not.toHaveText(annualRealText);
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();

    const monthlyRealText = (await realLocator.textContent()) ?? '';
    expect(parseEurText(monthlyRealText)).toBeGreaterThan(0);

    await page.reload();
    await expect(page.locator('[data-sim-state="ready"]')).toBeVisible();
    await expect(page.getByLabel('Rebalancing')).toHaveValue('monthly');
    await expect(realLocator).toHaveText(monthlyRealText);
  });
});
