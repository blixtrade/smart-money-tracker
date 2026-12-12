import { test, assert, calls, reset, fx } from './harness.js';
import { walletTrades, fresh, line } from '../index.js';

test('fetches trades', async () => { reset(); const d = await walletTrades('AEjQP2gxyVrrtJqUw5dCoNLgfjXhoTreJY8sTKar6dPv', { limit: 5 }); assert.equal(d.trades.length, fx['wallet-trades'].trades.length); assert.match(calls[0].url, /trades\?limit=5$/); });
test('only new trades come out, oldest first', () => { const seen = new Set(); const a = fresh(fx['wallet-trades'].trades, seen); assert.equal(a.length, 2); assert.equal(a[0].side, 'buy'); assert.equal(fresh(fx['wallet-trades'].trades, seen).length, 0); assert.ok(line('AEjQP2gxyVrrtJqUw5dCoNLgfjXhoTreJY8sTKar6dPv', a[0]).includes('BUY')); });
