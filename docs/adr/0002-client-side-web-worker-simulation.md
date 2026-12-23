# Client-side TypeScript simulation engine in a Web Worker

A two-asset monthly Monte Carlo simulation of 5,000–25,000 paths over multi-decade horizons executes interactively (sub-second to ~1 second) in modern JavaScript engines — fast enough to run entirely client-side without a backend, yet heavy enough to cause UI jank on the main thread. We will build a 100% client-side static TypeScript web application with a pure, framework-free `src/domain/` simulation engine executed inside a browser Web Worker, zero backend infrastructure, and scenario state persisted and shared purely via URL query parameters.

## Considered Options

- **Python backend (NumPy/SciPy + FastAPI) with browser UI**: Rejected because it requires server hosting, deployment ops, and network round-trips for every parameter tweak without offering meaningful speed advantages at this problem size.
- **Main-thread client-side execution**: Rejected because 25,000-path simulations with fat-tailed draws and per-path IRR calculations would cause noticeable UI jank during interactive slider adjustments.
- **`localStorage` fallback or server-side scenario storage**: Rejected to keep a single source of truth for scenario state, avoid URL-vs-storage precedence and sync bugs, and ensure every configuration is directly shareable via its URL.

## Consequences

- Statistical primitives (deterministic PRNG, variance-matched bivariate Student-t, AR(1) stochastic inflation, IRR solver) must be implemented and unit-tested directly in TypeScript (`src/domain/`) rather than imported from SciPy.
- Asynchronous worker execution can produce stale or out-of-order responses during rapid parameter edits; the worker protocol must enforce single-latest-result ordering (e.g., monotonic request IDs discarding stale replies, or cancelling superseded runs) and validate messages at the boundary.
- Worker responses should transfer compact aggregated series/metrics (or typed arrays) rather than large raw per-path object graphs to avoid structured-clone overhead.
- The app builds to static assets (`dist/`) runnable locally or on any static host, and closing a tab without saving or bookmarking the URL loses unsaved parameter edits.
