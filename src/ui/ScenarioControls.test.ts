import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MarketAssumptionsCard,
  ScenarioControls,
  SimulationEngineCard,
  YourPlanCard,
} from './ScenarioControls';
import { DEFAULT_TRACER_SCENARIO, type TracerScenario } from './scenarioUrl';

const noopUpdate = (): void => {};
const noopToggle = (): void => {};

function withOverrides(overrides: Partial<TracerScenario>): TracerScenario {
  return { ...DEFAULT_TRACER_SCENARIO, ...overrides };
}

describe('ScenarioControls', () => {
  it('renders Your Plan always open and Tier 2 cards collapsed by default with live summaries and no Customized pills on defaults', () => {
    const html = renderToStaticMarkup(
      createElement(ScenarioControls, {
        scenario: DEFAULT_TRACER_SCENARIO,
        onUpdate: noopUpdate,
      }),
    );

    expect(html).toContain('data-testid="your-plan-card"');
    expect(html).toContain('Your Plan');
    expect(html).toContain('data-testid="market-assumptions-card"');
    expect(html).toContain('data-testid="market-assumptions-card-summary"');
    expect(html).toContain(
      'Stocks 7%/16% · Bonds 3%/5% · ρ 0 · Log-Normal (GBM) · Constant Inflation (2%)',
    );
    expect(html).not.toContain('data-testid="market-assumptions-card-customized"');
    expect(html).toContain('<div id="market-assumptions-panel" hidden=""></div>');
    expect(html).not.toContain('id="stocks-return"');

    expect(html).toContain('data-testid="simulation-engine-card"');
    expect(html).toContain('data-testid="simulation-engine-card-summary"');
    expect(html).toContain('5.000 paths');
    expect(html).not.toContain('data-testid="simulation-engine-card-customized"');
    expect(html).toContain('<div id="simulation-engine-panel" hidden=""></div>');
    expect(html).not.toContain('id="simulation-paths"');
  });

  it('starts Tier 2 collapsed with Customized pills and updated summaries when scenario differs from defaults', () => {
    const customized = withOverrides({
      returnModel: 'student-t-moderate',
      numPaths: 15_000,
    });
    const html = renderToStaticMarkup(
      createElement(ScenarioControls, {
        scenario: customized,
        onUpdate: noopUpdate,
      }),
    );

    expect(html).toContain('data-testid="market-assumptions-card-customized"');
    expect(html).toContain('Fat-Tailed (Student-t) — Moderate (ν = 5)');
    expect(html).toContain('<div id="market-assumptions-panel" hidden=""></div>');
    expect(html).not.toContain('id="stocks-return"');

    expect(html).toContain('data-testid="simulation-engine-card-customized"');
    expect(html).toContain('15.000 paths');
    expect(html).toContain('<div id="simulation-engine-panel" hidden=""></div>');
    expect(html).not.toContain('id="simulation-paths"');
  });
});

describe('YourPlanCard', () => {
  it('disables Index Contributions to Inflation when monthly contribution is 0 while preserving its checked state and showing contextual hint', () => {
    const html = renderToStaticMarkup(
      createElement(YourPlanCard, {
        scenario: withOverrides({
          monthlyContributionEur: 0,
          indexContributionsToInflation: true,
        }),
        onUpdate: noopUpdate,
      }),
    );

    expect(html).toContain('Contributions');
    expect(html).toContain('Allocation, Rebalancing &amp; Tax');
    expect(html).toContain('Initial Lump Sum (EUR)');
    expect(html).toContain('Monthly Contribution (EUR)');
    expect(html).toContain('Index Contributions to Inflation');
    expect(html).toContain('Applies to recurring monthly deposits');
    expect(html).toMatch(/id="index-inflation"[^>]*checked=""[^>]*disabled=""|id="index-inflation"[^>]*disabled=""[^>]*checked=""/);

    expect(html).toContain('Time Horizon (Years)');
    expect(html).toContain('Rebalancing');
    expect(html).toContain('Bonds Tax Regime');
    expect(html).toContain('Stocks UCITS ETF: 26% (no loss offset)');
    expect(html).toContain('Allocation Schedule');
    expect(html).toContain('Period 1 Target Allocation (Stocks %)');
  });

  it('enables Index Contributions to Inflation and omits disabled hint when monthly contribution is positive', () => {
    const html = renderToStaticMarkup(
      createElement(YourPlanCard, {
        scenario: withOverrides({
          monthlyContributionEur: 500,
          indexContributionsToInflation: true,
        }),
        onUpdate: noopUpdate,
      }),
    );

    expect(html).toContain('id="index-inflation"');
    expect(html).not.toMatch(/id="index-inflation"[^>]*disabled=""/);
    expect(html).not.toContain('Applies to recurring monthly deposits');
  });

  it('shows minimum horizon hint when multiple allocation periods exist', () => {
    const html = renderToStaticMarkup(
      createElement(YourPlanCard, {
        scenario: withOverrides({
          horizonYears: 20,
          allocationSchedule: [
            { endYear: 10, targetStocksWeight: 0.8 },
            { endYear: 20, targetStocksWeight: 0.4 },
          ],
        }),
        onUpdate: noopUpdate,
      }),
    );

    expect(html).toContain('Min: 11 yrs (final period starts Y11)');
  });
});

describe('MarketAssumptionsCard', () => {
  it('renders Asset Classes, Return Dynamics, and Inflation sub-groups when expanded with Inflation Volatility disabled under Constant Inflation', () => {
    const html = renderToStaticMarkup(
      createElement(MarketAssumptionsCard, {
        scenario: DEFAULT_TRACER_SCENARIO,
        onUpdate: noopUpdate,
        isOpen: true,
        onToggle: noopToggle,
      }),
    );

    expect(html).toContain('id="market-assumptions-panel"');
    expect(html).not.toContain('data-testid="market-assumptions-card-summary"');

    expect(html).toContain('Asset Classes');
    expect(html).toContain('Stocks Expected Return (%)');
    expect(html).toContain('Stocks Volatility (%)');
    expect(html).toContain('Bonds Expected Return (%)');
    expect(html).toContain('Bonds Volatility (%)');

    expect(html).toContain('Return Dynamics');
    expect(html).toContain('Asset Correlation');
    expect(html).toContain('Return Model');

    expect(html).toContain('Inflation');
    expect(html).toContain('Inflation Rate (%)');
    expect(html).toContain('Inflation Model');
    expect(html).toContain('Inflation Volatility (%)');
    expect(html).toMatch(/id="inflation-volatility"[^>]*disabled=""/);
  });

  it('enables Inflation Volatility when Inflation Model is Stochastic Fat-Tailed Inflation', () => {
    const html = renderToStaticMarkup(
      createElement(MarketAssumptionsCard, {
        scenario: withOverrides({ inflationModel: 'stochastic-t', inflationVolatilityPct: 2.5 }),
        onUpdate: noopUpdate,
        isOpen: true,
        onToggle: noopToggle,
      }),
    );

    expect(html).toContain('id="inflation-volatility"');
    expect(html).not.toMatch(/id="inflation-volatility"[^>]*disabled=""/);
    expect(html).toContain('data-testid="market-assumptions-card-customized"');
  });
});

describe('SimulationEngineCard', () => {
  it('renders Simulation Paths control with range hint when expanded and hides collapsed summary', () => {
    const html = renderToStaticMarkup(
      createElement(SimulationEngineCard, {
        scenario: DEFAULT_TRACER_SCENARIO,
        onUpdate: noopUpdate,
        isOpen: true,
        onToggle: noopToggle,
      }),
    );

    expect(html).toContain('id="simulation-engine-panel"');
    expect(html).toContain('Simulation Paths');
    expect(html).toContain('id="simulation-paths"');
    expect(html).toContain('5.000–25.000 Monte Carlo paths');
    expect(html).not.toContain('data-testid="simulation-engine-card-summary"');
  });
});
