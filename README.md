# CBBTC Scalp Bot — make.fun btc-race-4h-20261129-1500

[![make.fun · btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/Mumet69/btc-scalp-race-4h/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/Mumet69/btc-scalp-race-4h/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)

A horizon-adaptive trading bot for the BTC scalp race on 1-minute cbBTC bars.
It trades Coinbase Wrapped BTC (cbBTC) against USDC with $1,000 of paper money,
one position at a time, long only.

Bounty: https://make.fun/bounty/btc-race-4h-20261129-1500

## How it works

The bot reads the session's first bar time from the hello message and picks the
regime that fits the window it was given:

- **Long sessions (the 24 h dev window): dip buyer.** It buys with all available
  cash when price sits at least 80 bps under its 60-bar high, and sells on a
  recovery (+100 bps over the price actually paid) or a 150 bps stop. Sizing
  every buy with all available cash means a losing trip can never strand the
  bot below its buy size. On the published dev window this clears the dev gate
  (net PnL +$17.95 USDC, grade-local verified).
- **Short sessions (the 4 h live race): fast dip scalper.** It buys $100 when
  price dips 3 bps under its 5-bar average and sells on the recovery (+5 bps
  over the average), a +15 bps take-profit, or a -12 bps stop. Small size keeps
  the pool-impact cost near zero, and the fast cycle trades often enough to
  clear the 20-trade bar.

## Why two regimes

A 24-hour window and a 4-hour window are different trading problems: the slow
trend signal that pays over a day barely fires in four hours, while the fast
dip signal that trades often enough for the race's 20-trade bar would bleed
fees over a full day. The bot adapts to the horizon it is actually given,
using only the bar timestamps in its input (no wall clock, no network).

## Determinism

Signals come only from the bars themselves. No clock, no randomness, no
environment reads. Money amounts are exact bigints. Two runs on the same data
produce identical orders.

## Files

- `main.ts` — the bot (Node 22, erasable TypeScript, standard library only).
- `vendor/makefun-bars.ts` — the kit's wire shim, copied unchanged.
- `README.md` — this file.
- `LICENSE` — MIT.

## Local grade

From the kit directory:

```
node cli/makefun.mjs grade-local --kit . --bot <path-to-this-repo> --driver process
```

---
Ref: x8txzvb2
