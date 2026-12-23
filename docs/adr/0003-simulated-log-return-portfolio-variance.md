# Simulated annualised nominal log-return variance for `Portfolio Variance`

With multi-period `Allocation Schedule`s, optional `Period-Boundary Rebalance`, and `Buy-and-Hold` weight drift, there is no single static weight vector for Markowitz `Portfolio Variance`. We compute `Portfolio Variance` empirically across simulated paths as $\frac{1}{T}\mathrm{Var}_{\text{paths}}(\ln \text{nominalTWR}_T)$ rather than analytically from target weights or on real returns.

## Considered Options

- **Analytical annualised integrated variance ($\frac{1}{T}\sum_i d_i\,\mathbf{w}_i^\top\boldsymbol{\Sigma}\,\mathbf{w}_i$)**: Noise-free and exact for continuous adherence to target weights, avoiding the Jensen's-inequality error of averaging weights first ($\mathbf{\bar{w}}^\top\boldsymbol{\Sigma}\,\mathbf{\bar{w}}$). Rejected because it ignores `Buy-and-Hold` weight drift and would falsely report lower risk when `Period-Boundary Rebalance` is disabled with no DCA deposits to shift holdings.
- **Simulated annualised *real* log-return variance ($\frac{1}{T}\mathrm{Var}_{\text{paths}}(\ln \text{realTWR}_T)$)**: Captures purchasing-power return dispersion under `Stochastic Fat-Tailed Inflation`. Rejected because the AR(1) inflation process ($\phi = 0.9$) has persistent multi-year autocorrelation whose cumulative variance grows faster than linearly with `Time Horizon` $T$, making $1/T$ annualisation horizon-dependent; nominal TWR keeps `Portfolio Variance` horizon-invariant and directly comparable to nominal asset `Volatility` inputs, while real purchasing-power risk remains captured by `Real Wealth` percentile bands, `Terminal Wealth Variance`, and `Max Drawdown`.
- **Single-path sample variance of periodic returns**: Rejected because planned shifts in expected return between `Allocation Period`s inflate single-path variance via between-period mean shifts; cross-path variance of $\ln \text{nominalTWR}_T$ removes deterministic schedule mean shifts cleanly.

## Consequences

- `Portfolio Variance` truthfully reflects `Buy-and-Hold` drift, `Rebalancing` frequency, realised rebalancing taxes, and whether `Period-Boundary Rebalance` is enabled, while converging to analytical integrated variance under frequent rebalancing and remaining finite under `Fat-Tailed (Student-t)` ($\nu = 3$) draws.
- Even for a single-period `Buy-and-Hold` scenario, `Portfolio Variance` now reflects simulated equity drift and carries small Monte Carlo sampling variance rather than matching the closed-form static Markowitz formula.
- Under `Constant Inflation`, nominal and real log-return variances are identical; under `Stochastic Fat-Tailed Inflation`, `Portfolio Variance` isolates nominal asset-allocation risk rather than inflation risk.
