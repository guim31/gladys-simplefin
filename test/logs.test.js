// -----------------------------------------------------------------------------
// What the integration writes to `docker logs`: at info, only the lifecycle
// (the start, the claim, SimpleFIN lost and back, a scene trigger, a user
// action), never one line per reading; a failure that repeats is logged
// once, plus one line when it is over. Money is private: no amount, no
// account or bank name, no token and no Access URL, even at debug.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_URL,
  AUTHORIZATION,
  CONFIG,
  SETUP_TOKEN,
  captureLogs,
  createAll,
  createApi,
  createWorld,
  cycle,
  fixture,
} from './helpers/world.js';

const strip = (line) => line.text.replace(/^\[[^\]]+\] /, '');

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

test('the start is two info lines: started, token claimed', async (t) => {
  const lines = captureLogs(t, 'info');
  await world(t);
  assert.deepEqual(lines.map(strip), [
    '[INFO] [simplefin] Started: SimpleFIN read every 4 h',
    '[INFO] [simplefin] Setup token claimed',
  ]);
});

test('normal readings write nothing at info', async (t) => {
  const w = await world(t);
  await createAll(w);
  const lines = captureLogs(t, 'info');
  for (let i = 0; i < 4; i += 1) {
    w.api.body.accounts[0].balance = String(1000 + i);
    await cycle(w);
  }
  assert.deepEqual(lines, []);
});

test('SimpleFIN down at every reading: one warning, then one line at recovery', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  w.api.down = 502;
  for (let i = 0; i < 4; i += 1) {
    await cycle(w);
  }
  assert.deepEqual(lines.map(strip), [
    '[WARN] [simplefin] Reading SimpleFIN failed: SimpleFIN answered HTTP 502',
  ]);
  w.api.down = false;
  await cycle(w);
  assert.deepEqual(lines.slice(1).map(strip), ['[INFO] [simplefin] SimpleFIN answers again']);
});

test('messages of the Bridge: their codes once, never their text', async (t) => {
  const lines = captureLogs(t, 'info');
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const w = await world(t, { api });
  await cycle(w);
  await cycle(w);
  assert.deepEqual(lines.map(strip).slice(2), [
    '[WARN] [simplefin] SimpleFIN reports: con.auth',
    '[INFO] [simplefin] Scene trigger: Connection error (con.auth)',
  ]);
});

test('even at debug: no amount, no name, no token, no Access URL', async (t) => {
  const lines = captureLogs(t, 'debug');
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const w = await world(t, { api, config: { ...CONFIG, low_balance_threshold: '2000' } });
  await createAll(w);
  api.body.accounts[2]['available-balance'] = '10';
  await cycle(w, 1);
  await w.fake.action('check_now', {});
  await w.fake.sceneAction('read_balances', {});
  await w.fake.widgetGet('balances', {});
  api.down = 403;
  await cycle(w);
  await w.fake.configUpdated({ setup_token: 'wrong-token' });
  await w.fake.configUpdated({ setup_token: SETUP_TOKEN });
  const text = lines.map(strip).join('\n');
  assert.ok(lines.length > 5);
  for (const secret of [
    SETUP_TOKEN,
    ACCESS_URL,
    'secret-0000',
    'user-0000',
    AUTHORIZATION.slice(6),
    'wrong-token',
    'Example',
    'Checking',
    'Toronto',
    '1520',
    '1,520',
    '842',
    '3200',
    '3,200',
  ]) {
    assert.ok(!text.includes(secret), `"${secret}" in the logs`);
  }
});
