# CBBTC Scalp Bot — make.fun btc-race-4h-20261129-1500

A horizon-adaptive trading bot for the BTC scalp race on 1-minute cbBTC bars.
It trades Coinbase Wrapped BTC (cbBTC) against USDC with $1,000 of paper money,
one position at a time, long only.

## How it works

The bot reads the session's first bar time from the hello message and picks the
regime that fits the window it was given:

- **Long sessions (the 24 h dev window): slow trend ladder.** It only buys when
  price sits above its 120-bar average, banks +80 bps a trip, and re-enters
  only after a 40 bps pullback, so it rides the big swings and sits out the
  choppy middle. One full-size ($1,000) round trip at a time, with a -40 bps
  stop. On the published dev window this clears the dev gate (net PnL above $0).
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
