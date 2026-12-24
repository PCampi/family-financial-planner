import { expect, type Locator, type Page } from '@playwright/test';

export type CollapsibleCardTestId = 'market-assumptions-card' | 'simulation-engine-card';

export const MARKET_ASSUMPTIONS_CARD: CollapsibleCardTestId = 'market-assumptions-card';
export const SIMULATION_ENGINE_CARD: CollapsibleCardTestId = 'simulation-engine-card';

const COLLAPSIBLE_CARD_TITLES: Readonly<Record<CollapsibleCardTestId, string>> = {
  'market-assumptions-card': 'Market & Inflation Assumptions',
  'simulation-engine-card': 'Simulation Engine',
};

export interface CollapsibleCardHandle {
  readonly section: Locator;
  readonly toggle: Locator;
  readonly summary: Locator;
  readonly customized: Locator;
  readonly setExpanded: (expanded: boolean) => Promise<void>;
}

export function parseItalianNumber(text: string | null): number {
  if (!text) {
    throw new Error('Expected non-empty numeric text');
  }
  const normalized = text.replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    throw new Error(`Could not parse Italian number from "${text}"`);
  }
  return value;
}

export const parseEurText = parseItalianNumber;

async function setToggleExpanded(toggle: Locator, expanded: boolean): Promise<void> {
  const target = String(expanded);
  if ((await toggle.getAttribute('aria-expanded')) !== target) {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', target);
}

export function getCollapsibleCard(
  page: Page,
  cardTestId: CollapsibleCardTestId,
): CollapsibleCardHandle {
  const section = page.getByTestId(cardTestId);
  const toggle = section.getByRole('button', {
    name: COLLAPSIBLE_CARD_TITLES[cardTestId],
    exact: true,
  });

  return {
    section,
    toggle,
    summary: page.getByTestId(`${cardTestId}-summary`),
    customized: page.getByTestId(`${cardTestId}-customized`),
    setExpanded: (expanded: boolean) => setToggleExpanded(toggle, expanded),
  };
}
