# Family Finance Planner

A browser-based financial asset allocation simulator for modelling real, after-tax wealth outcomes of a Stocks/Bonds portfolio under Italian tax law.

## Language

### Portfolio & Inputs

**Asset Class**:
One of the two investable categories in a portfolio — `Stocks` or `Bonds` — characterised by its annualised expected return and `Volatility`.

**Target Allocation**:
The desired percentage weight split between `Stocks` and `Bonds`, summing to 100%.
_Avoid_: Portfolio mix, split

**Volatility**:
The annualised standard deviation of an `Asset Class`'s return.
_Avoid_: Stddev, risk, variance (as an input)

**Asset Correlation**:
The correlation coefficient ($\rho \in [-1, 1]$) describing how `Stocks` and `Bonds` returns move together.

**Return Model**:
The statistical process selected to generate simulated asset returns over time: either `Log-Normal (GBM)` for standard compounding or `Fat-Tailed (Student-t)` with Mild, Moderate, or Severe tail presets for extreme market events.

**Time Horizon**:
The total duration of a simulation, measured in years.

**Inflation Rate**:
The target annual rate of purchasing-power erosion used to express `Nominal Wealth` in `Real Wealth` terms.

**Inflation Model**:
How inflation evolves over time: either `Constant Inflation` at a fixed annual `Inflation Rate` or `Stochastic Fat-Tailed Inflation` with random shocks around that target rate.

**Contribution Strategy**:
The schedule by which capital enters the portfolio: `Lump Sum` (an upfront deposit) or `Dollar-Cost Averaging` (recurring monthly deposits, optionally indexed to inflation).
_Avoid_: Funding plan

**Cash-Flow-First Rebalancing**:
Automated rebalancing that directs incoming `Dollar-Cost Averaging` contributions to the underweight `Asset Class` first, selling the overweight `Asset Class` only on the scheduled rebalance date if drift remains.

### Italian Tax Model

**UCITS ETF**:
An accumulating European harmonised ETF held under Italian *regime amministrato*, taxed on realised capital gains at 26% (`Stocks`) or 12.5% white-list government / 26% corporate (`Bonds`), with no capital-loss offsetting across gains.

**Prezzo Medio di Carico (PMC)**:
The weighted-average acquisition cost of a `UCITS ETF` holding under Italian *regime amministrato*, used to calculate taxable capital gains upon sale.
_Avoid_: FIFO, LIFO, average price

### Simulation Outputs

**Net Liquidatable Wealth**:
The spendable EUR remaining if the entire portfolio were sold at a given date, after deducting accrued Italian capital gains tax.
_Avoid_: Gross wealth, paper value

**Nominal Wealth**:
`Net Liquidatable Wealth` expressed in future, unadjusted EUR.

**Real Wealth**:
`Net Liquidatable Wealth` deflated by cumulative inflation into today's purchasing power.

**Real IRR**:
The annualised real money-weighted rate of return earned on the user's actual cash-flow schedule, reflecting the purchasing-power growth of money in pocket.
_Avoid_: Portfolio CAGR (when DCA is active)

**Time-Weighted CAGR (TWR)**:
The annualised compound growth rate of the allocation strategy itself, independent of `Dollar-Cost Averaging` contribution timing, reported in both real and nominal terms.

**Percentile Band**:
The range enclosing a stated share of simulated paths at each point in time — 5th–95th for the 90% band and 2.5th–97.5th for the 95% band.
_Avoid_: Confidence interval

**Portfolio Variance**:
The combined annualised return variance of the blended `Stocks` and `Bonds` portfolio.
_Avoid_: Global variance

**Terminal Wealth Variance**:
The variance of final portfolio value across all simulated paths at the end of the `Time Horizon`.
_Avoid_: Global variance

**Max Drawdown**:
The largest peak-to-trough percentage drop of a simulated path's real Time-Weighted Return Index (net of realised rebalancing taxes, unaffected by new deposits).

**Time to Recovery**:
The elapsed duration from the peak preceding a path's `Max Drawdown` until the real Time-Weighted Return Index regains that peak.

**Unrecovered Path**:
A simulated path whose real Time-Weighted Return Index remains below its `Max Drawdown` peak when the `Time Horizon` ends.
