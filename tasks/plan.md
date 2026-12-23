# Implementation Plan: Tracer Bullet — End-to-End Minimal Vertical Slice

## Overview

Build the thinnest complete vertical slice of the **Family Finance Planner** on feature branch `feat/tracer-bullet` to prove how every architectural layer fits together end-to-end: pure TypeScript domain engine (`src/domain/`) -> typed Web Worker bridge (`src/worker/`) -> URL-persisted React + Tailwind CSS + Recharts UI (`src/ui/`) -> Playwright Chromium E2E suite against `vite preview` (`e2e/`).

### Minimal Tracer-Bullet Scope

**Included (proves every architectural seam):**
- **Inputs (3 user-editable controls + URL-persisted seed):**
  - `Target Allocation` (`Stocks` %; `Bonds` = `100% - Stocks`)
  - `Lump Sum` initial deposit (EUR)
  - `Time Horizon` (years)
  - Deterministic PRNG `seed` (in URL params with default `42`)
- **Fixed domain defaults (not yet exposed as UI controls):**
  - `Asset Class` assumptions: `Stocks` (7% expected return, 16% `Volatility`, 26% tax), `Bonds` (3% expected return, 5% `Volatility`, 12.5% white-list government tax), `Asset Correlation` $\rho = 0.0$
  - `Return Model`: `Log-Normal (GBM)` (monthly steps, 500 paths default for instant tracer feedback)
  - `Inflation Model`: `Constant Inflation` at 2% `Inflation Rate`
  - `Contribution Strategy`: `Lump Sum` only, `Buy-and-Hold` (no rebalancing sales yet)
- **Tax model ([ADR 0001](../docs/adr/0001-italian-ucits-etf-tax-model.md)):**
  - `UCITS ETF` holdings tracking `Prezzo Medio di Carico (PMC)`, separate 26% (`Stocks`) and 12.5% (`Bonds`) capital gains tax, non-offsettable losses (€0 tax on losses, no cross-asset offset), and non-mutating hypothetical liquidation for `Net Liquidatable Wealth`.
- **Outputs:**
  - Terminal median `Real Wealth` and `Nominal Wealth` readouts (with `data-sim-state` and minimal `data-testid` hooks)
  - One declarative Recharts chart showing `Real Wealth` median (`p50`) and 90% `Percentile Band` (`p5`–`p95`) across the `Time Horizon`
- **Verification gates:** `npm run typecheck`, `npm test`, `npm run test:e2e`, and `npm run check`.

**Explicitly excluded (deferred to post-tracer feature slices):**
- `Fat-Tailed (Student-t)` returns & tail presets (`Mild`/`Moderate`/`Severe`)
- `Stochastic Fat-Tailed Inflation` (AR(1))
- `Dollar-Cost Averaging` (DCA) & inflation-indexed contributions
- `Cash-Flow-First Rebalancing` & scheduled taxable rebalancing (`Annual`/`Monthly`)
- Corporate `Bonds` 26% tax toggle
- `Real IRR`, `Time-Weighted CAGR (TWR)`, `Portfolio Variance`, `Terminal Wealth Variance`
- `Max Drawdown`, `Time to Recovery`, `Unrecovered Path` analytics
- 95% (`2.5th–97.5th`) `Percentile Band`, responsive polish, presets, dark mode, and copy-URL UX

## Architecture Decisions

- **Functional core in `src/domain/` with zero runtime dependencies:** Pure functions and plain immutable types (`types.ts`, `tax.ts`, `prng.ts`, `simulate.ts`) per `AGENTS.md`. A lightweight seeded PRNG factory (`createPrng(seed)`) avoids classes while keeping hot monthly Monte Carlo loops allocation-light.
- **Exact `PMC` & hypothetical liquidation boundary from day one:** Even with a single `Lump Sum` buy and `Buy-and-Hold`, modelling `UCITS ETF` holdings with `{ units, pmc, taxRate }` and pure `buyHolding` / `calculateHypotheticalLiquidation` establishes the ADR 0001 invariants immediately so later DCA and rebalancing slices compose without rewrites.
- **Compact worker payloads with monotonic `requestId`:** Per [ADR 0002](../docs/adr/0002-client-side-web-worker-simulation.md), the worker returns only yearly aggregated percentiles (`realP5`, `realP50`, `realP95`, `nominalP50`) and terminal medians rather than raw per-path arrays. Monotonic `requestId` tokens discard stale replies during rapid input changes, and runtime validators guard the worker message boundary.
- **URL query parameters as the single source of truth:** `scenarioUrl.ts` parses/clamps query params (`stocks`, `lumpSum`, `horizon`, `seed`) and writes updates via `window.history.replaceState` with zero `localStorage` fallback (ADR 0002).
- **Independent economic invariants in tests:** Unit tests validate against hand-derived closed-form zero-volatility compounding + Italian ETF tax formulas (not mirrored code). E2E tests verify real Web Worker execution, Recharts SVG rendering, URL reload persistence, `Real Wealth < Nominal Wealth` under positive inflation, and exact linear scaling (homogeneity of degree 1) when doubling `Lump Sum`.
- **Feature branch workflow:** All tracer-bullet commits land atomically on `feat/tracer-bullet` using Conventional Commits, leaving `main` clean until reviewed.

## Dependency Graph

```
Task 1: Project toolchain scaffold (Vite, TS, React, Tailwind, Recharts, Vitest)
    │
    └── Task 2: Italian UCITS ETF tax & PMC ledger (src/domain/tax.ts)
            │
            └── Task 3: Deterministic GBM Monte Carlo simulator (src/domain/)
                    │
                    └── Task 4: Typed Web Worker simulation bridge (src/worker/)
                            │
                            ├── Task 5: URL query-parameter scenario state (src/ui/scenarioUrl.ts)
                            │       │
                            │       └── Task 6: Minimal tracer-bullet UI wired to worker (src/ui/)
                            │               │
                            │               └── Task 7: Playwright E2E suite against vite preview (e2e/)
```

## Task List

Tasks and full acceptance criteria are tracked in [tasks/todo.md](todo.md).

### Phase 1: Foundation & Domain Core
- [ ] Task 1: Bootstrap project toolchain scaffold
- [ ] Task 2: Implement Italian UCITS ETF tax ledger
- [ ] Task 3: Implement deterministic GBM Monte Carlo simulator

### Checkpoint: Domain Foundation
- [ ] `npm run typecheck` and `npm test` pass with zero errors
- [ ] `src/domain/` has zero runtime dependencies and verifies ADR 0001 + determinism invariants

### Phase 2: Worker Bridge & Minimal UI
- [ ] Task 4: Implement typed Web Worker simulation bridge
- [ ] Task 5: Implement URL query-parameter scenario state
- [ ] Task 6: Build minimal tracer-bullet UI wired to worker

### Checkpoint: Vertical Slice Integrated
- [ ] `npm run typecheck`, `npm test`, and `npm run build` succeed cleanly
- [ ] Manual smoke check confirms slider/input edits update URL, run worker off-thread, and redraw Recharts

### Phase 3: End-to-End Verification
- [ ] Task 7: Add Playwright E2E suite against production build

### Checkpoint: Complete
- [ ] `npm run check` (`typecheck` + `test` + `test:e2e`) passes cleanly
- [ ] All acceptance criteria met on `feat/tracer-bullet` and ready for review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Vite Web Worker bundling behaves differently between `vite dev` and `vite build` / `vite preview` | High | Use standard Vite ESM worker syntax (`new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' })`) and gate Task 7 on `vite preview` of the production bundle. |
| Recharts `ResponsiveContainer` renders zero width/height inside headless Chromium or unstyled flex containers | Med | Wrap the chart in an explicit fixed-height container (`h-80 w-full`) and assert non-empty rendered SVG `<path>` elements in Playwright. |
| Playwright Chromium binary download or `npm install` requires network access outside sandbox | Med | Install npm packages and Chromium browser in explicit, minimal commands; keep tests completely offline once installed. |
| Scope creep into polished UI or extra financial models before validating the architecture | Med | Strictly hold fixed defaults for return/inflation/rebalancing models in this branch; track full v1 features as subsequent vertical slices after reviewing the tracer bullet. |

## Open Questions

1. **Path count for tracer bullet:** Defaulting to `500` paths keeps the tracer instant and proves Monte Carlo aggregation; would you prefer `1,000` or `5,000` right away to feel real worker latency?
2. **Chart type:** A single `Real Wealth` chart with median (`p50`) + 90% `Percentile Band` (`p5`–`p95`) proves Recharts fan-chart rendering with minimal JSX; does that cover what you want to see in the tracer, or would you also like a `Nominal Wealth` line on the same chart?
3. **Branch commit cadence:** Plan assumes 1 atomic Conventional Commit per task (7 small commits on `feat/tracer-bullet`). Confirm if you want to review the plan as-is and kick off implementation.
