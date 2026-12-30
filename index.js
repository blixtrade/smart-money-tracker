import { call, addr, API, KEY_URL, MemecoinApiError } from './lib/client.js';
import { usd, pct, num, short, ago, yes, table } from './lib/format.js';
export { API, KEY_URL, MemecoinApiError };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const USAGE = 'Usage: smart-money-tracker <wallet> [more wallets...] [--min-sol <n>] [--interval 30] [--once] [--json]\nOr put one wallet per line in wallets.txt.';

/** A wallet's latest memecoin buys and sells. */
export const walletTrades = (wallet, { limit = 10, ...o } = {}) => call('/v1/memecoin/wallet/' + addr(wallet, 'wallet') + '/trades', { ...o, query: { limit } });

/** Trades not seen before, oldest first. Adds them to seen. */
export function fresh(trades, seen) {
  const out = (trades || []).filter((t) => !seen.has(t.signature));
  out.forEach((t) => seen.add(t.signature));
  return out.reverse();
}

export const line = (wallet, t, label) => [ago(t.at).padStart(4), (label || short(wallet)).padEnd(12), t.side === 'buy' ? 'BUY ' : 'SELL', num(t.sol, 3).padStart(8) + ' SOL', t.mint].join('  ');

export async function run(args) {
  const raw = args['min-sol'] ?? 0;
  const minSol = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  if (!Number.isFinite(minSol) || minSol < 0) throw new Error('--min-sol must be a finite non-negative number');
  const interval = args.interval === undefined ? 30 : typeof args.interval === 'boolean' || (typeof args.interval === 'string' && !args.interval.trim()) ? NaN : Number(args.interval);
  if (!Number.isFinite(interval) || interval < 1) throw new Error('Invalid --interval: use a number of seconds >= 1.\n' + USAGE);
  let wallets = args._;
  if (!wallets.length) { try { const { readFileSync } = await import('node:fs'); wallets = readFileSync('wallets.txt', 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#')); } catch { /* none */ } }
  if (!wallets.length) throw new Error(USAGE);
  wallets.forEach((w) => addr(w, 'wallet'));
  if (!process.env.MEMECOINAPI_KEY) throw new MemecoinApiError(`No API key. Make one at ${KEY_URL}, then: export MEMECOINAPI_KEY=c2a_...`, 401, 'missing_api_key');
  const seen = new Set();
  let first = true;
  for (;;) {
    for (const w of wallets) {
      let d;
      try { d = await walletTrades(w, { limit: 10 }); }
      catch (e) { console.error('wallet ' + short(w) + ': ' + e.message); continue; }
      for (const t of fresh(d.trades, seen)) {
        if ((first && !args.once) || (t.sol || 0) < minSol) continue;
        console.log(args.json ? JSON.stringify({ wallet: w, ...t }) : line(w, t));
      }
    }
    if (first && !args.once) console.log('Watching ' + wallets.length + ' wallet(s). New trades show up here.');
    first = false;
    if (args.once) return null;
    await sleep(interval * 1000);
  }
}
