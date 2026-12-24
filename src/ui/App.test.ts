import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './App';
import { DEFAULT_TRACER_SCENARIO } from './scenarioUrl';

describe('PageHeader', () => {
  it('renders title, always-enabled Reset Defaults button beside status badge, and Tier 1 summary subtitle for single-period scenario', () => {
    const html = renderToStaticMarkup(
      createElement(PageHeader, {
        scenario: DEFAULT_TRACER_SCENARIO,
        status: 'ready',
        onReset: () => {},
      }),
    );

    expect(html).toContain('Family Finance Planner');
    expect(html).toContain('Reset Defaults');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Reset Defaults/);
    expect(html).toContain('Ready');
    expect(html).toContain('60/40 (20 yrs) · Lump Sum · Buy-and-Hold · Gov Bonds 12.5%');
    expect(html).not.toContain('Log-Normal (GBM)');
    expect(html).not.toContain('5.000 paths');
  });

  it('renders multi-period allocation schedule summary and running status badge', () => {
    const html = renderToStaticMarkup(
      createElement(PageHeader, {
        scenario: {
          ...DEFAULT_TRACER_SCENARIO,
          horizonYears: 25,
          allocationSchedule: [
            { endYear: 10, targetStocksWeight: 0.9 },
            { endYear: 25, targetStocksWeight: 0.1 },
          ],
          rebalanceSchedule: 'annual',
          bondsTaxProfile: 'corporate',
        },
        status: 'running',
        onReset: () => {},
      }),
    );

    expect(html).toContain('Simulating…');
    expect(html).toContain(
      '90/10 (Y1–10) → 10/90 (Y11–25) · Lump Sum · Annual Rebalancing · Corp Bonds 26%',
    );
  });
});
