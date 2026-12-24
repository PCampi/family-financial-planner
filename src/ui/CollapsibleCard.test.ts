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
  it('renders accessible collapsed disclosure with valid aria-controls IDREF, stable labelledby, and summary describedby', () => {
    const html = renderCard();

    expect(html).toContain('data-testid="market-assumptions-card"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="market-assumptions-panel"');
    expect(html).toContain('aria-labelledby="market-assumptions-title"');
    expect(html).toContain('aria-describedby="market-assumptions-summary"');
    expect(html).toContain('id="market-assumptions-title"');
    expect(html).toContain('Market &amp; Inflation Assumptions');
    expect(html).toContain('id="market-assumptions-summary"');
    expect(html).toContain('data-testid="market-assumptions-card-summary"');
    expect(html).toContain('Stocks 7%/15% · Bonds 3%/5%');
    expect(html).toContain('rounded-lg px-4 py-3');
    expect(html).not.toContain('data-testid="market-assumptions-card-customized"');
    expect(html).toContain('<div id="market-assumptions-panel" hidden=""></div>');
    expect(html).not.toContain('Expanded control body');
  });

  it('includes Customized pill in aria-describedby when customized while collapsed', () => {
    const html = renderCard({ customized: true });

    expect(html).toContain('id="market-assumptions-customized"');
    expect(html).toContain('data-testid="market-assumptions-card-customized"');
    expect(html).toContain('aria-describedby="market-assumptions-customized market-assumptions-summary"');
    expect(html).toContain('Customized');
  });

  it('hides inline summary, uses rounded-t-lg, and renders panel body when expanded', () => {
    const html = renderCard({ isOpen: true, customized: true });

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-controls="market-assumptions-panel"');
    expect(html).toContain('aria-labelledby="market-assumptions-title"');
    expect(html).toContain('aria-describedby="market-assumptions-customized"');
    expect(html).toContain('rounded-t-lg px-4 py-3');
    expect(html).toContain('id="market-assumptions-panel"');
    expect(html).not.toContain('hidden=""');
    expect(html).toContain('Expanded control body');
    expect(html).toContain('data-testid="market-assumptions-card-customized"');
    expect(html).not.toContain('data-testid="market-assumptions-card-summary"');
    expect(html).not.toContain('Stocks 7%/15% · Bonds 3%/5%');
  });

  it('omits aria-describedby when expanded and not customized', () => {
    const html = renderCard({ isOpen: true, customized: false });

    expect(html).not.toContain('aria-describedby=');
  });
});
