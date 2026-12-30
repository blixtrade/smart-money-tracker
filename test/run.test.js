import { test, assert, calls, reset, fx } from './harness.js';
import { parse } from '../lib/args.js';
import { walletTrades, fresh, line, run } from '../index.js';

test('fetches trades', async () => { reset(); const d = await walletTrades('AEjQP2gxyVrrtJqUw5dCoNLgfjXhoTreJY8sTKar6dPv', { limit: 5 }); assert.equal(d.trades.length, fx['wallet-trades'].trades.length); assert.match(calls[0].url, /trades\?limit=5$/); });
test('only new trades come out, oldest first', () => { const seen = new Set(); const a = fresh(fx['wallet-trades'].trades, seen); assert.equal(a.length, 2); assert.equal(a[0].side, 'buy'); assert.equal(fresh(fx['wallet-trades'].trades, seen).length, 0); assert.ok(line('AEjQP2gxyVrrtJqUw5dCoNLgfjXhoTreJY8sTKar6dPv', a[0]).includes('BUY')); });

test('--min-sol filters both output modes with an inclusive cutoff', async (t) => {
  const { wallet, trades } = fx['wallet-trades'];
  t.mock.method(Date, 'now', () => Date.parse(trades[0].at) + 60000);
  const log = t.mock.method(console, 'log', () => {});
  const output = async (...flags) => {
    log.mock.resetCalls();
    await run(parse([wallet, '--once', ...flags]));
    return log.mock.calls.map((call) => call.arguments[0]);
  };

  const all = await output();
  assert.equal(all.length, 2);
  assert.deepEqual(await output('--min-sol', '0'), all);
  assert.deepEqual(await output('--min-sol=1'), [all[1]]);
  const rows = await output('--json', '--min-sol', String(trades[0].sol));
  assert.deepEqual(rows.map((row) => JSON.parse(row)), [{ wallet, ...trades[0] }]);
  assert.deepEqual(await output('--min-sol', '2'), []);
});

test('--min-sol rejects invalid values before making a request', async () => {
  reset();
  for (const flag of ['--min-sol', '--min-sol=', '--min-sol= ', '--min-sol=-0.5', '--min-sol=abc', '--min-sol=Infinity']) {
    await assert.rejects(run(parse([fx['wallet-trades'].wallet, '--once', flag])), /--min-sol/);
  }
  assert.equal(calls.length, 0);
});
test('an invalid --interval is rejected', async () => { for (const interval of ['0', '-2', 'foo']) { reset(); await assert.rejects(run({ _: ['AEjQP2gxyVrrtJqUw5dCoNLgfjXhoTreJY8sTKar6dPv'], once: true, interval }), /Invalid --interval/); assert.equal(calls.length, 0); } });
test('run rejects --interval without a value', async () => { await assert.rejects(run({ _: ['W'], interval: true, once: true }), /Invalid --interval/); });

test('one failing wallet logs an error and the rest still emit (#2)', async (t) => {
  const good = fx['wallet-trades'].wallet;
  const bad = 'So11111111111111111111111111111111111111112';
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes(bad)
    ? new Response(JSON.stringify({ error: { message: 'rate limited' } }), { status: 429, headers: { 'content-type': 'application/json' } })
    : original(url);
  const log = t.mock.method(console, 'log', () => {});
  const err = t.mock.method(console, 'error', () => {});
  try {
    await run(parse([bad, good, '--once']));
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(err.mock.calls.length, 1);
  assert.match(err.mock.calls[0].arguments[0], /rate limited/);
  assert.equal(log.mock.calls.length, 2);
});

test('invalid wallet and missing key still throw before the loop (#2)', async () => {
  await assert.rejects(run(parse(['not-a-wallet', '--once'])), /Solana wallet/);
  const key = process.env.MEMECOINAPI_KEY;
  delete process.env.MEMECOINAPI_KEY;
  try {
    await assert.rejects(run(parse([fx['wallet-trades'].wallet, '--once'])), /No API key/);
  } finally {
    process.env.MEMECOINAPI_KEY = key;
  }
});
