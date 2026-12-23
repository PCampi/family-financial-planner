# Family Finance Planner — Agent Guide

Client-side browser simulator for a two-asset (`Stocks` / `Bonds`) portfolio under simplified Italian UCITS ETF tax rules (`TypeScript`, `Vite`, `React`, `Tailwind CSS`, `Recharts`, `Vitest`, `Playwright`).

## Read Before Acting

- **Serena**: Before exploring or editing code, call Serena's `initial_instructions` (for the manual and session ID) and `activate_project` for this repository, then use Serena for code navigation and edits.
- [GLOSSARY.md](GLOSSARY.md) — **Vocabulary**: read before naming types, fields, metrics, or UI labels, and update inline when domain terms change.
- [docs/adr/0001-italian-ucits-etf-tax-model.md](docs/adr/0001-italian-ucits-etf-tax-model.md) — **Tax Model**: read before touching capital gains tax, `PMC` cost basis, taxable rebalancing sales, or `Net Liquidatable Wealth` liquidation.
- [docs/adr/0002-client-side-web-worker-simulation.md](docs/adr/0002-client-side-web-worker-simulation.md) — **Architecture**: read before changing simulation execution, worker messaging, persistence, or adding runtime dependencies.

## Module Boundaries

- `src/domain/` — Pure, framework-free TypeScript with zero runtime dependencies (seeded PRNG, return and inflation models, Italian ETF tax and rebalancing ledger, drawdown/recovery/IRR analytics). Verified with Vitest unit tests.
- `src/worker/` — Browser Web Worker running `src/domain/` simulations off the main thread.
- `src/ui/` — Declarative React + Tailwind CSS + Recharts views, URL query-parameter scenario state, and debounced worker dispatch. Prefer minimal, declarative Recharts JSX over imperative chart plumbing.
- `e2e/` — Playwright (Chromium) end-to-end tests running against the production build (`vite preview`), verifying real Web Worker execution, Recharts rendering, URL query-parameter persistence, and independent economic invariants via accessible labels and minimal `data-sim-state` / `data-testid` readouts.

## Engineering Standards

- **Functional style**: Prefer pure functions, plain immutable data types, and function composition over classes and mutable object-oriented state.
- **Clear interfaces**: Keep module and function boundaries explicit, minimal, and strongly typed so callers depend only on narrow contracts rather than internal details.
- **Test-gated delivery**: Every production code change requires automated tests (unit, integration, or end-to-end) verifying observable behaviour and domain invariants against independently derived expectations — avoid tautological tests that mirror implementation logic.
- **Type-check gate**: TypeScript type checking must pass with zero errors before shipping any change.
- **Atomic commits**: Make each commit a complete, independently deployable functional change with its applicable verification gate passing.
- **Conventional Commits**: Use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`); prefer a title-only message and add a body only when explaining complex or non-obvious changes.

## Verification Commands

- `npm run typecheck` — TypeScript check (`tsc --noEmit`).
- `npm test` — Vitest unit and integration suite (`src/domain/`, worker/state contracts).
- `npm run test:e2e` — Playwright Chromium E2E suite against the built app (`vite preview`). Required only for changes that touch outside `src/domain/`.
- `npm run check` — Full pre-ship gate (`typecheck`, `test`, and `test:e2e`) for changes outside `src/domain/`; domain-only changes gate on `typecheck` and `test`.

## Domain & Math Invariants

- **Deterministic randomness**: Draw all stochastic samples from an injected seeded PRNG so identical inputs and seeds reproduce bit-identical results.
- **Variance-matched fat tails**: Rescale Student-t shocks to exact unit variance and generate stock/bond draws via bivariate common-gamma mixing so tail presets (`Mild`/`Moderate`/`Severe`, $\nu = 10, 5, 3$) thicken joint crash tails while preserving input `Volatility`.
- **Stochastic inflation**: Model `Stochastic Fat-Tailed Inflation` as a mean-reverting AR(1) process around the target `Inflation Rate` driven by variance-matched Student-t shocks (`Inflation Volatility` parameter).
- **Cash-flow-first rebalancing**: Route incoming `Dollar-Cost Averaging` deposits to the underweight `Asset Class` first; execute taxable rebalancing sales only for remaining drift on the active schedule (`Annual`, `Monthly`, or `Buy-and-Hold`).
- **Italian UCITS ETF taxation**: Follow [ADR 0001](docs/adr/0001-italian-ucits-etf-tax-model.md) for tax rates, `PMC` lifecycle, non-offsettable losses, hypothetical liquidation, and v1 omissions.
- **Real & nominal outputs**: Report `Net Liquidatable Wealth` in both real and nominal EUR, keeping `Real IRR` (money-weighted) distinct from real and nominal `Time-Weighted CAGR (TWR)`.
- **Drawdown & recovery integrity**: Compute `Max Drawdown` and `Time to Recovery` per path on the real Time-Weighted Return Index (unaffected by DCA deposits). Treat `Unrecovered Paths` as censored (`Infinity`) in the `Time to Recovery` percentiles (`p50`, `p90`, `p95`), report the conditional mean over recovered paths, and always display `% Unrecovered Paths`.

## Documentation Discipline

- Keep `GLOSSARY.md` free of implementation details and synced with domain terms as they evolve.
- Add an ADR in `docs/adr/` only when a decision is hard to reverse, surprising without context, and the result of a real trade-off.
