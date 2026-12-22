# Simplified Italian UCITS ETF tax model without loss compensation

Under Italian tax law (TUIR), capital gains on UCITS ETFs are classified as *redditi di capitale* while capital losses are *redditi diversi*, meaning ETF losses cannot legally offset ETF gains. We model holdings strictly as accumulating UCITS ETFs under *regime amministrato* — taxing realised gains at 26% for Stocks and 12.5% (white-list government, toggleable to 26%) for Bonds using weighted-average cost basis (`PMC`), with no *zainetto fiscale* loss compensation, and omitting *Imposta di Bollo* and brokerage/TER fees to keep v1 simple.

## Considered Options

- **Direct instruments (*redditi diversi*) with tax-loss harvesting**: Rejected for v1 because the target portfolio uses UCITS ETFs where Italian law disallows ETF-to-ETF loss offsetting, and tracking 4-year expiring *zainetto fiscale* buckets plus 48.08% cross-rate scaling adds substantial complexity.
- **Including 0.20%/yr *Imposta di Bollo***: Explicitly omitted to keep the v1 tax model focused on capital gains realisation.

## Consequences

- Realised losses during rebalancing or liquidation incur €0 tax and do not reduce taxes on future gains; this reflects Italian UCITS ETF law, not a missing feature.
- `Net Liquidatable Wealth` slightly overstates real-world Italian net wealth by ~0.20%/year due to the omitted *Imposta di Bollo*.
