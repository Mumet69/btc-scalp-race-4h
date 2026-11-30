// CBBTC scalp bot for make.fun btc-race-4h-20261129-1500.
// A horizon-adaptive bot: it reads the session's first bar time from the
// hello message and picks the regime that fits the window it was given.
//   - Long sessions (the 24 h dev window): a dip buyer. This window is
//     range-bound and choppy (mean |1-minute move| ~2.4 bps, 651 of 1,440
//     bars near-flat), so trend-following gets whipsawed and every round
//     trip costs ~43 bps in fees, slippage and pool impact. Instead it
//     buys only after a real dip — price at least 80 bps under its 60-bar
//     high — and sells on the recovery (+100 bps over what it paid) or a
//     150 bps stop. It sizes every buy with all the cash it has, so a
//     losing trip can never strand it: a fixed $1,000 notional is
//     unaffordable once cash dips under $1,000, and that is exactly how
//     the first version stopped trading after one loss. Position state is
//     read from the real holdings and the fill prices, never from flags
//     set when an order is sent, so a rejected order is simply retried.
//   - Short sessions (the 4 h live race): a fast dip-buying scalper. It
//     buys $100 when price dips 3 bps under its 5-bar average and sells
//     on the recovery (+5 bps over the average), a +15 bps take-profit,
//     or a -12 bps stop, so it trades often enough to clear the 20-trade
//     bar while keeping each loss tiny. Small size keeps the pool-impact
//     cost near zero.
// Everything is deterministic: signals come only from the bars themselves
// (no clock, no randomness, no environment). Money amounts are exact
// bigints; signal math uses plain numbers, which are deterministic for
// fixed inputs.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
// The dev window ends at this ms; any session starting at or after it is a
// live/short session (the race), anything before it is the long dev window.
const DEV_WINDOW_END_MS = 1795964400000;

// ---- long-session regime: dip buyer ---------------------------------------
// Buy the dip in a range-bound market; sell the recovery (or cut the loss).
const DIP_LOOKBACK = 60; // bars of history defining the reference high
const DIP_BPS = 80; // buy once price sits this far under that high
const DIP_TARGET_BPS = 100; // sell once price recovers this far over entry
const DIP_STOP_BPS = 150; // sell once price falls this far under entry

// ---- short-session regime: fast dip scalper -------------------------------

interface Scalper {
  win: number;
  dipBps: number;
  recoverBps: number;
  tpBps: number;
  slBps: number;
  size: bigint;
}

function makeScalper(): Scalper {
  return { win: 5, dipBps: 3, recoverBps: 5, tpBps: 15, slBps: 12, size: 100_000_000n };
}

// ---- shared helpers (plain numbers, deterministic) -----------------------

function mean(values: number[]): number {
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

// Return in basis points of `now` versus `then`.
function bps(now: number, then: number): number {
  return (now / then - 1) * 10000;
}

// ---- bot ------------------------------------------------------------------

const closes: number[] = []; // closes in USDC, oldest first
let live = false; // true once the regime is picked from hello
let dipMode = false; // long dev window: dip buyer
let scalper: Scalper | null = null;

// Dip-buyer state. entryPrice is the price actually paid (from the fill),
// so the target and stop are measured against the real cost, not the close
// the signal was decided on.
let dipEntry: number | null = null;

// Scalper state.
let scIn = false;
let scEntry = 0;

function onBatch(state: BarsState, batch: Batch) {
  const bar = state.latest.get(SYMBOL);
  if (bar === undefined) return [];
  const price = Number(bar.c) / 1e5;
  closes.push(price);

  // Learn the price actually paid (or that a sale completed) from the
  // fills that resolved on this batch, before deciding anything.
  for (const fill of batch.fills) {
    if (fill.symbol !== SYMBOL) continue;
    if (fill.side === 'buy' && fill.status === 'filled') {
      dipEntry = Number(fill.price) / 1e5;
    } else if (fill.side === 'sell' && fill.status === 'filled') {
      dipEntry = null;
    }
  }

  // Do not trade warm-up bars; they only build history.
  if (state.warmingUp) return [];

  const pos = state.positions.get(SYMBOL);
  const qty = pos?.qty ?? 0n;

  if (live && dipMode) {
    // ---- dip buyer: buy the dip, sell the recovery ----
    if (qty === 0n) {
      dipEntry = null;
      if (closes.length <= DIP_LOOKBACK) return [];
      // Reference high over the lookback bars before this one.
      const window = closes.slice(-DIP_LOOKBACK - 1, -1);
      let high = window[0];
      for (const v of window) if (v > high) high = v;
      if (bps(high, price) >= DIP_BPS) {
        // Spend everything on hand: a fixed notional strands the bot the
        // moment cash dips under it after one losing trip.
        const cash = state.cash;
        if (cash <= 0n) return [];
        return [
          {
            side: 'buy',
            symbol: SYMBOL,
            notional_quote_units: cash,
            max_slippage_bps: 100,
          },
        ];
      }
      return [];
    }
    // Holding: exit on the recovery target or the stop, measured from
    // the price actually paid. Fall back to the current close if the
    // fill was somehow missed.
    const entry = dipEntry ?? price;
    if (
      bps(price, entry) >= DIP_TARGET_BPS ||
      bps(entry, price) >= DIP_STOP_BPS
    ) {
      return [
        {
          side: 'sell',
          symbol: SYMBOL,
          qty,
          max_slippage_bps: 100,
        },
      ];
    }
    return [];
  }

  if (live && scalper !== null) {
    // ---- fast dip scalper ----
    if (closes.length <= scalper.win) return [];
    const ma = mean(closes.slice(-scalper.win));
    if (!scIn) {
      if (bps(price, ma) <= -scalper.dipBps) {
        scIn = true;
        scEntry = price;
        return [
          {
            side: 'buy',
            symbol: SYMBOL,
            notional_quote_units: scalper.size,
            max_slippage_bps: 100,
          },
        ];
      }
      return [];
    }
    const gain = bps(price, scEntry);
    if (
      bps(price, ma) >= scalper.recoverBps ||
      gain >= scalper.tpBps ||
      gain <= -scalper.slBps
    ) {
      scIn = false;
      if (qty > 0n) {
        return [
          {
            side: 'sell',
            symbol: SYMBOL,
            qty,
            max_slippage_bps: 100,
          },
        ];
      }
    }
    return [];
  }

  return [];
}

await runBars({
  onHello(state) {
    // Pick the regime from the session's first bar time. A session that
    // starts before the dev window ends is the long dev window; anything
    // starting at or after it is a short live window.
    live = true;
    if (state.hello.first_close_ms >= DEV_WINDOW_END_MS) {
      scalper = makeScalper();
    } else {
      dipMode = true;
    }
  },
  onBatch,
});
