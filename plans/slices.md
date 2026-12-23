# Family Finance Planner — Vertical Slices

Ordered vertical slices from domain engine (`src/domain/`) through Web Worker (`src/worker/`), URL-persisted UI (`src/ui/`), and Playwright E2E verification (`e2e/`). Each slice delivers independently testable, end-to-end functionality.

## Slice 0 — Tracer Bullet (`Done`)
- **Scope:** `Lump Sum` + `Buy-and-Hold`, `Log-Normal (GBM)`, `Constant Inflation` (2%), `UCITS ETF` `PMC` & hypothetical liquidation tax (`26%` `Stocks` / `12.5%` `Bonds`, non-offsettable losses), typed Web Worker with monotonic `requestId`, URL query-parameter persistence, Italian EUR formatting (`it-IT`), `Real Wealth` 90% `Percentile Band` (`p5`–`p95`) + median chart, and Playwright Chromium E2E against `vite preview`.

## Slice 1 — `Dollar-Cost Averaging` (DCA) (`Done`)
- **Scope:** Recurring monthly deposits (`monthlyContributionEur`), optional inflation indexing (`indexContributionsToInflation`), `€0` initial `Lump Sum` pure-DCA support, per-path monthly `cpi` tracker (creating the drop-in seam for Slice 5), weighted-average `PMC` updates on every monthly buy split by `Target Allocation`, URL persistence (`monthly`, `indexInflation`), accessible UI controls, and E2E tests.

## Slice 2 — Performance & Drawdown Analytics (`Done`)
- **Scope:** `Real IRR` (money-weighted on actual cash flows), Real & Nominal `Time-Weighted CAGR (TWR)` (independent of DCA timing), `Max Drawdown`, `Time to Recovery` (censored `Infinity` median + conditional mean over recovered paths), `% Unrecovered Paths`, `Portfolio Variance`, `Terminal Wealth Variance`, and 95% `Percentile Band` (`2.5th–97.5th`).

## Slice 3 — `Cash-Flow-First Rebalancing` & Realised Rebalancing Tax (`Done`)
- **Scope:** `sellHolding` with unchanged `PMC` on partial sales and `PMC = 0` reset on full exit ([ADR 0001](docs/adr/0001-italian-ucits-etf-tax-model.md)), immediate realised capital gains tax with non-offsettable losses, routing incoming `Dollar-Cost Averaging` deposits to the underweight `Asset Class` first, scheduled taxable rebalancing (`Buy-and-Hold` / `Annual` / `Monthly`), and keeping the real Time-Weighted Return Index net of realised rebalancing taxes.

## Slice 4 — `Fat-Tailed (Student-t)` Returns (`Done`)
- **Scope:** Variance-matched bivariate common-gamma Student-t shocks for `Mild` ($\nu = 10$), `Moderate` ($\nu = 5$), and `Severe` ($\nu = 3$) tail presets, preserving input `Volatility` while thickening joint crash tails.

## Slice 5 — `Stochastic Fat-Tailed Inflation` (`Done`)
- **Scope:** Mean-reverting AR(1) inflation process around target `Inflation Rate` driven by variance-matched Student-t shocks (`Inflation Volatility` parameter), plugging directly into Slice 1's per-path monthly `cpi` tracker.

## Slice 6 — Remaining Market/Tax Controls & Scale (`Done`)
- **Scope:** Expose `Stocks`/`Bonds` expected returns & `Volatility`, `Asset Correlation`, `Inflation Rate`, corporate vs government `Bonds` (`26%` / `12.5%`) scenario tax toggle, simulation path count (`5,000–25,000` paths), and UI polish.

## Slice 7 — Multi-Period `Allocation Schedule` & Allocation-over-Time Chart (`Done`)
- **Scope:** Contiguous whole-year `Allocation Period`s forming a gapless `Allocation Schedule` anchored to `Time Horizon`, configurable `Period-Boundary Rebalance` (active under `Buy-and-Hold`, auto-covered under `Annual`/`Monthly`), simulated annualised nominal log-return `Portfolio Variance` ([ADR 0003](docs/adr/0003-simulated-log-return-portfolio-variance.md)), yearly realised vs. target allocation tracking, uniform `periods=` URL persistence, period editor UI with add/edit/delete and horizon-shrink floor, standalone Allocation-over-Time chart below `WealthChart`, and Playwright E2E coverage.
