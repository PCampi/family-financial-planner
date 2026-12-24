import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollapsibleCard } from './CollapsibleCard';

function renderCard(overrides: Partial<Parameters<typeof CollapsibleCard>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(
      CollapsibleCard,
      {
        id: 'market-assumptions',
        testId: 'market-assumptions-card',
        title: 'Market & Inflation Assumptions',
        summary: 'Stocks 7%/15% · Bonds 3%/5%',
        customized: false,
        isOpen: false,
        onToggle: () => {},
        children: createElement('p', null, 'Expanded control body'),
        ...overrides,
      },
    ),
  );
}

describe('CollapsibleCard', () => {
  it('renders accessible collapsed disclosure with live summary and omits body and Customized pill by default', () => {
    const html = renderCard();

    expect(html).toContain('data-testid="market-assumptions-card"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="market-assumptions-panel"');
    expect(html).toContain('Market &amp; Inflation Assumptions');
    expect(html).toContain('data-testid="market-assumptions-card-summary"');
    expect(html).toContain('Stocks 7%/15% · Bonds 3%/5%');
    expect(html).not.toContain('data-testid="market-assumptions-card-customized"');
    expect(html).not.toContain('id="market-assumptions-panel"');
    expect(html).not.toContain('Expanded control body');
  });

  it('renders Customized pill when customized is true', () => {
    const html = renderCard({ customized: true });

    expect(html).toContain('data-testid="market-assumptions-card-customized"');
    expect(html).toContain('Customized');
  });

  it('hides inline summary and renders panel body when expanded', () => {
    const html = renderCard({ isOpen: true, customized: true });

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-controls="market-assumptions-panel"');
    expect(html).toContain('id="market-assumptions-panel"');
    expect(html).toContain('Expanded control body');
    expect(html).toContain('data-testid="market-assumptions-card-customized"');
    expect(html).not.toContain('data-testid="market-assumptions-card-summary"');
    expect(html).not.toContain('Stocks 7%/15% · Bonds 3%/5%');
  });
});
