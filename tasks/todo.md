# Task List: Tracer Bullet — End-to-End Minimal Vertical Slice

Branch: `feat/tracer-bullet`
Plan: [tasks/plan.md](plan.md)

---

## Task 1: Bootstrap project toolchain scaffold

**Description:** Initialize the client-side TypeScript, Vite, React, Tailwind CSS, Recharts, and Vitest project configuration with the verification scripts defined in `AGENTS.md` (`typecheck`, `test`, `build`, `preview`) and a minimal entry point so the build and type-check pipelines work from the first commit.

**Acceptance criteria:**
- [x] `package.json` declares React, React DOM, Recharts, Tailwind CSS (`@tailwindcss/vite`), Vite, TypeScript, and Vitest, with scripts `dev`, `build`, `preview`, `typecheck`, and `test`.
- [x] `tsconfig.json` enables strict TypeScript checking across `src/` with zero errors on `npm run typecheck`.
- [x] `vite build` produces a clean static `dist/` bundle and `.gitignore` excludes `node_modules/`, `dist/`, and test output folders.

**Verification:**
- [x] Typecheck passes: `npm run typecheck`
- [x] Build succeeds: `npm run build`

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `tsconfig.json`
- `vite.config.ts`
- `index.html`
- `.gitignore`
- `src/main.tsx`

**Estimated scope:** Medium (6 small config/scaffold files)

---

## Task 2: Implement Italian UCITS ETF tax ledger

**Description:** Create the pure, immutable `UCITS ETF` holding model and tax functions in `src/domain/tax.ts` implementing [ADR 0001](../docs/adr/0001-italian-ucits-etf-tax-model.md): weighted-average `Prezzo Medio di Carico (PMC)` updates on buys, separate 26% (`Stocks`) and 12.5% (`Bonds`) capital gains rates, zero tax and zero cross-asset offset on losses, and non-mutating hypothetical liquidation for `Net Liquidatable Wealth`.

**Acceptance criteria:**
- [x] Pure functions `buyHolding` and `calculateHypotheticalLiquidation` enforce ADR 0001 `PMC` and non-offsettable loss invariants without mutating input holdings.
- [x] Unit tests verify hand-derived exact EUR tax outputs for profitable `Stocks` (26%), profitable `Bonds` (12.5%), mixed gain/loss portfolios (confirming zero loss offsetting), and multi-buy weighted-average `PMC`.
- [x] `src/domain/tax.ts` imports zero external runtime dependencies.

**Verification:**
- [x] Typecheck passes: `npm run typecheck`
- [x] Tests pass: `npm test`

**Dependencies:** Task 1

**Files likely touched:**
- `src/domain/tax.ts`
- `src/domain/tax.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 3: Implement deterministic GBM Monte Carlo simulator

**Description:** Build the pure, framework-free two-asset (`Stocks`/`Bonds`) monthly `Log-Normal (GBM)` simulator in `src/domain/` using an injected deterministic seeded PRNG, `Lump Sum` + `Buy-and-Hold` + `Constant Inflation`, yearly hypothetical liquidation into `Real Wealth` and `Nominal Wealth`, and compact percentile aggregation (`p5`, `p50`, `p95`).

**Acceptance criteria:**
- [x] Identical inputs and seeds produce bit-identical `SimulationResult` outputs; zero-volatility runs match hand-derived closed-form compounding minus Italian UCITS ETF tax and constant inflation deflation.
- [x] Independent invariant tests confirm degree-1 linear scaling (doubling `Lump Sum` exactly doubles all wealth percentiles), `Real Wealth < Nominal Wealth` under positive `Inflation Rate`, and single-asset edge allocations (`100% Stocks` vs `100% Bonds`).
- [x] All `src/domain/` modules remain pure TypeScript with zero runtime dependencies and use `GLOSSARY.md` terminology.

**Verification:**
- [x] Typecheck passes: `npm run typecheck`
- [x] Tests pass: `npm test`

**Dependencies:** Task 2

**Files likely touched:**
- `src/domain/types.ts`
- `src/domain/prng.ts`
- `src/domain/simulate.ts`
- `src/domain/simulate.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Tasks 1–3 (Domain Foundation)
- [x] `npm run typecheck` passes with zero errors
- [x] `npm test` passes all domain unit & invariant tests
- [x] `src/domain/` has zero third-party/framework imports
- [x] Review domain contracts before wiring the Web Worker

---

## Task 4: Implement typed Web Worker simulation bridge

**Description:** Define the validated request/response message protocol (`requestId` + compact `SimulationResult` payload) in `src/worker/protocol.ts` and implement the module Web Worker in `src/worker/simulation.worker.ts` executing `runSimulation` off the main thread per [ADR 0002](../docs/adr/0002-client-side-web-worker-simulation.md).

**Acceptance criteria:**
- [x] Protocol boundary validators (`parseWorkerRequest`, `parseWorkerResponse`) reject malformed messages and expose a pure `isLatestResponse` guard for monotonic `requestId` ordering.
- [x] `simulation.worker.ts` executes `runSimulation` off-thread and returns either a compact `ok: true` result envelope or a structured `ok: false` error envelope.
- [x] Unit tests cover valid/invalid message parsing, error envelopes, and stale-response rejection.

**Verification:**
- [x] Typecheck passes: `npm run typecheck`
- [x] Tests pass: `npm test`

**Dependencies:** Task 3

**Files likely touched:**
- `src/worker/protocol.ts`
- `src/worker/protocol.test.ts`
- `src/worker/simulation.worker.ts`

**Estimated scope:** Medium (3 files)

---

## Task 5: Implement URL query-parameter scenario state

**Description:** Create pure serialization and parsing helpers in `src/ui/scenarioUrl.ts` so the minimal tracer-bullet scenario (`stocks`, `lumpSum`, `horizon`, `seed`) lives solely in URL query parameters with safe clamping and defaults per [ADR 0002](../docs/adr/0002-client-side-web-worker-simulation.md).

**Acceptance criteria:**
- [ ] `parseScenarioFromSearch` and `serializeScenarioToSearch` round-trip valid tracer-bullet scenarios losslessly.
- [ ] Missing, non-numeric, or out-of-range query parameters fall back safely to clamped valid defaults without throwing.
- [ ] Unit tests verify round-trip fidelity, missing-param defaults, and boundary clamping (`stocks` in `[0, 100]`, positive `lumpSum`, valid `horizon`).

**Verification:**
- [ ] Typecheck passes: `npm run typecheck`
- [ ] Tests pass: `npm test`

**Dependencies:** Task 3

**Files likely touched:**
- `src/ui/scenarioUrl.ts`
- `src/ui/scenarioUrl.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 6: Build minimal tracer-bullet UI wired to worker

**Description:** Build the debounced Web Worker React hook (`src/ui/useSimulation.ts`) and a minimal, unpolished Tailwind CSS + Recharts view (`src/ui/App.tsx`) with accessible inputs synced to URL query parameters, `data-sim-state` and terminal `Net Liquidatable Wealth` readouts, and a declarative `Real Wealth` 90% `Percentile Band` (`p5`–`p95`) + median (`p50`) chart.

**Acceptance criteria:**
- [ ] Accessible `<label>`-bound inputs for `Target Allocation` (`Stocks` %), `Lump Sum` (EUR), and `Time Horizon` (years) update `window.history.replaceState` and dispatch debounced runs to the Web Worker while discarding stale `requestId` replies.
- [ ] The UI exposes `data-sim-state` (`running` | `ready` | `error`) and minimal `data-testid` readouts for terminal median `Real Wealth` and `Nominal Wealth`.
- [ ] A declarative Recharts chart plots `Real Wealth` median (`p50`) and 90% `Percentile Band` (`p5`–`p95`) over `Time Horizon` inside a sized container.

**Verification:**
- [ ] Typecheck passes: `npm run typecheck`
- [ ] Tests pass: `npm test`
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: open `npm run preview`, tweak `Target Allocation` and `Lump Sum`, verify URL updates, chart redraws, and reload restores exact values.

**Dependencies:** Task 4, Task 5

**Files likely touched:**
- `src/ui/useSimulation.ts`
- `src/ui/App.tsx`
- `src/index.css`
- `src/main.tsx`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Tasks 4–6 (Vertical Slice Integrated)
- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass cleanly
- [ ] Interactive worker execution and URL persistence confirmed via `vite preview`
- [ ] Review UI contract & accessibility hooks before locking E2E tests

---

## Task 7: Add Playwright E2E suite against production build

**Description:** Configure Playwright (Chromium) against `vite preview` of the production build (`dist/`), wire `test:e2e` and `check` scripts into `package.json`, and add `e2e/tracer-bullet.spec.ts` verifying real Web Worker execution, Recharts SVG rendering, URL persistence across reloads, and independent economic invariants.

**Acceptance criteria:**
- [ ] `playwright.config.ts` builds and serves `dist/` via `vite preview`, and `package.json` defines `test:e2e` and `check` (`typecheck` + `test` + `test:e2e`).
- [ ] E2E test verifies `data-sim-state="ready"`, non-empty Recharts SVG chart paths, `Real Wealth < Nominal Wealth` under positive inflation, and exact 2x linear scaling when doubling `Lump Sum` via the accessible input.
- [ ] E2E test verifies editing inputs updates URL query parameters and `page.reload()` restores both inputs and identical terminal wealth outputs.

**Verification:**
- [ ] Full gate passes: `npm run check`

**Dependencies:** Task 6

**Files likely touched:**
- `playwright.config.ts`
- `e2e/tracer-bullet.spec.ts`
- `package.json`

**Estimated scope:** Medium (3 files)

---

## Checkpoint: After Task 7 (Complete)
- [ ] `npm run check` (`typecheck`, `test`, and `test:e2e`) passes with zero errors
- [ ] All acceptance criteria met on `feat/tracer-bullet`
- [ ] Review end-to-end tracer bullet with human before merging or expanding v1 features
