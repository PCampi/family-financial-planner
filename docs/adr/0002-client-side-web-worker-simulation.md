# Client-side TypeScript simulation engine in a Web Worker

A two-asset monthly Monte Carlo simulation of 5,000–25,000 paths over multi-decade horizons executes in tens of milliseconds in modern JavaScript engines. We will build a 100% client-side static web application (Vite, React, TypeScript, Recharts, Tailwind CSS) with a pure, framework-free `src/domain/` simulation engine executed inside a browser Web Worker, and zero backend infrastructure.

## Considered Options

- **Python backend (NumPy/SciPy + FastAPI) with browser UI**: Rejected because it requires server hosting, deployment ops, and network round-trips for every parameter tweak without offering meaningful speed advantages at this problem size.
- **Main-thread client-side execution**: Rejected because 25,000-path simulations with fat-tailed draws and per-path IRR calculations would cause noticeable UI jank during interactive slider adjustments.

## Consequences

- Statistical primitives (deterministic PRNG, variance-matched bivariate Student-t, AR(1) stochastic inflation, IRR solver) must be implemented and unit-tested directly in TypeScript (`src/domain/`) rather than imported from SciPy.
- The app builds to static assets (`dist/`) runnable locally or on any static host, with scenarios persisted and shared purely via URL query parameters.
