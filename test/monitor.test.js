// -----------------------------------------------------------------------------
// The monitor against a fake SimpleFIN Bridge: the claim kept in the internal
// configuration, the daily quota, the devices and their states, the scene
// triggers, the connection status, the container's own timer, and what is
// kept under /data.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_URL,
  CONFIG,
  SETUP_TOKEN,
  createAll,
  createApi,
  createClock,
  createWorld,
  cycle,
  deviceNamed,
  featureId,
  fixture,
} from './helpers/world.js';
import { DAILY_BUDGET } from '../src/monitor.js';
import { tokenFingerprint } from '../src/simplefin.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const HOUR = 60 * 60 * 1000;
const last = (w, name, key) => w.fake.lastState(featureId(deviceNamed(w, name), key));
const events = (w, key) => w.fake.sceneEvents.filter((event) => event.key === key);

test('the setup token is claimed once, and the Access URL kept in the internal config', async (t) => {
  const w = await world(t);
  assert.equal(w.api.claims(), 1);
  assert.equal(w.api.reads(), 1);
  assert.equal(w.fake.config.access_url, ACCESS_URL);
  assert.equal(w.fake.config.token_fingerprint, tokenFingerprint(SETUP_TOKEN));
  assert.deepEqual(w.fake.connectionStatus, { connected: true });

  // Saving the form again, or another setting, claims nothing.
  await w.fake.configUpdated({ setup_token: SETUP_TOKEN, language: 'en' });
  assert.equal(w.api.claims(), 1);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a restart uses the stored Access URL without claiming again', async (t) => {
  const api = createApi();
  const first = await createWorld({ api });
  await first.app.stop();
  const w = await world(t, { api, config: { ...first.fake.config }, dataDir: first.dataDir });
  assert.equal(api.claims(), 1);
  assert.equal(api.reads(), 2);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a token already claimed elsewhere: the status says to disable it', async (t) => {
  const api = createApi();
  api.claimed = true;
  const w = await world(t, { api });
  assert.equal(api.reads(), 0);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.fr, /déjà servi.*compromis/);
  assert.match(w.fake.connectionStatus.message.en, /already used, or may be compromised/);
});

test('no token, a wrong token, an Access URL pasted directly', async (t) => {
  const none = await world(t, { config: {} });
  assert.match(none.fake.connectionStatus.message.en, /Paste a SimpleFIN setup token/);
  const wrong = await world(t, { config: { setup_token: 'hello' } });
  assert.match(wrong.fake.connectionStatus.message.en, /not a SimpleFIN setup token/);
  assert.equal(wrong.api.requests.length, 0);
  const direct = await world(t, { config: { setup_token: ACCESS_URL } });
  assert.equal(direct.api.claims(), 0);
  assert.equal(direct.api.reads(), 1);
  assert.equal(direct.fake.config.access_url, ACCESS_URL);
});

test('one device per account, the states of the added ones only', async (t) => {
  const w = await world(t);
  assert.deepEqual(
    w.fake.discoveredDevices.map((device) => device.name),
    ['SimpleFIN Savings', 'SimpleFIN Checking', 'SimpleFIN Empty Account'],
  );
  assert.equal(w.fake.states.length, 0);
  await createAll(w, (device) => device.name === 'SimpleFIN Checking');
  assert.equal(last(w, 'SimpleFIN Checking', 'balance'), 25584.47);
  assert.equal(last(w, 'SimpleFIN Checking', 'available'), 25584.47);
  assert.equal(last(w, 'SimpleFIN Checking', 'currency'), 'USD');
  // 1796342400 = 2026-12-04 00:00 UTC, shown in the time zone of Gladys (New York).
  assert.equal(last(w, 'SimpleFIN Checking', 'balance_date'), '3 déc. 2026, 19:00');
  assert.equal(last(w, 'SimpleFIN Savings', 'balance'), undefined);
  assert.deepEqual(w.fake.widgetRefreshes.slice(-1), ['balances']);
});

test('only the changes are published', async (t) => {
  const w = await world(t);
  await createAll(w);
  const count = w.fake.states.length;
  await cycle(w);
  assert.equal(w.fake.states.length, count);
  w.api.body.accounts[1].balance = '25000.00';
  await cycle(w);
  assert.equal(w.fake.states.length, count + 1);
  assert.equal(last(w, 'SimpleFIN Checking', 'balance'), 25000);
});

test('the container reads on its own timer, without onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const clock = createClock();
  const w = await world(t, { timers: true, clock, config: { ...CONFIG, refresh_interval: '2' } });
  assert.equal(w.api.reads(), 1);
  clock.advance(2 * HOUR);
  t.mock.timers.tick(2 * HOUR);
  await w.monitor.running;
  assert.equal(w.api.reads(), 2);
  assert.equal(w.fake.requests.filter((r) => r.path === '/poll').length, 0);
});

test('the daily budget: 24 requests over 24 hours, whatever asks, kept across restarts', async (t) => {
  const api = createApi();
  const first = await createWorld({ api });
  for (let i = 1; i < DAILY_BUDGET; i += 1) {
    await cycle(first, 0.5);
  }
  assert.equal(api.reads(), DAILY_BUDGET);
  await cycle(first, 0.5);
  assert.equal(api.reads(), DAILY_BUDGET, 'over budget: no request');
  const failed = await first.fake.action('check_now', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /budget quotidien/);
  await first.app.stop();

  // A restart does not reset the count.
  const clock = createClock(first.clock.time);
  const w = await world(t, {
    api,
    clock,
    config: { ...first.fake.config },
    dataDir: first.dataDir,
  });
  assert.equal(api.reads(), DAILY_BUDGET);
  // Once the first request is a day old, one more is allowed.
  clock.time = first.clock.time + 12 * HOUR;
  await w.monitor.runCycle();
  assert.equal(api.reads(), DAILY_BUDGET + 1);
});

test('the test button does not ask twice within 10 minutes', async (t) => {
  const w = await world(t);
  const ack = await w.fake.action('check_now', {});
  assert.equal(ack.success, true);
  assert.equal(w.api.reads(), 1);
  assert.match(ack.data.message.en, /less than 10 minutes ago/);
  w.clock.advance(11 * 60 * 1000);
  const again = await w.fake.action('check_now', {});
  assert.equal(w.api.reads(), 2);
  assert.match(again.data.message.fr, /SimpleFIN répond : 3 compte\(s\)/);
});

test('access revoked (403) or payment (402): status, and no retry until the configuration changes', async (t) => {
  const w = await world(t);
  w.api.down = 403;
  await cycle(w);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.en, /disabled on the SimpleFIN Bridge/);
  const reads = w.api.reads();
  await cycle(w);
  assert.equal(w.api.reads(), reads, 'a refused access is not asked again');
  w.api.down = 402;
  await w.fake.configUpdated({ ...CONFIG, refresh_interval: '6' });
  assert.match(w.fake.connectionStatus.message.fr, /abonnement/);
  w.api.down = false;
  await w.fake.configUpdated({ ...CONFIG, refresh_interval: '4' });
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('SimpleFIN down: status, last states kept, back at the next reading', async (t) => {
  const w = await world(t);
  await createAll(w);
  w.api.down = 'network';
  await cycle(w);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.es, /no responde/);
  const read = await w.fake.sceneAction('read_balances', {});
  assert.equal(read.success, true, 'the last reading still serves');
  w.api.down = false;
  await cycle(w);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
});

test('low balance: once per crossing, on the available balance, armed again above', async (t) => {
  const w = await world(t, { config: { ...CONFIG, low_balance_threshold: '1 000' } });
  await createAll(w);
  assert.equal(events(w, 'low_balance').length, 0, 'the first reading is the starting point');
  const checking = w.api.body.accounts[1];
  checking['available-balance'] = '950.5';
  await cycle(w);
  await cycle(w);
  const [event] = events(w, 'low_balance');
  assert.equal(events(w, 'low_balance').length, 1);
  assert.deepEqual(event.data, {
    device: deviceNamed(w, 'SimpleFIN Checking').external_id,
    account: 'SimpleFIN Checking',
    balance: 950.5,
    threshold: 1000,
    currency: 'USD',
    text: event.data.text,
  });
  // Intl separates with narrow no-break spaces.
  assert.equal(
    event.data.text.replace(/\s/g, ' '),
    'SimpleFIN Checking : solde sous 1 000,00 $US, à 950,50 $US.',
  );
  checking['available-balance'] = '1500';
  await cycle(w);
  checking['available-balance'] = '10';
  await cycle(w);
  assert.equal(events(w, 'low_balance').length, 2);
});

test('low balance: nothing for an account not added, nor without threshold', async (t) => {
  const w = await world(t, { config: { ...CONFIG, low_balance_threshold: '1000' } });
  await createAll(w, (device) => device.name !== 'SimpleFIN Checking');
  w.api.body.accounts[1]['available-balance'] = '5';
  await cycle(w);
  assert.equal(events(w, 'low_balance').length, 0);
  const none = await world(t);
  await createAll(none);
  none.api.body.accounts[1]['available-balance'] = '5';
  await cycle(none);
  assert.equal(events(none, 'low_balance').length, 0);
});

test('a connection error fires once while it lasts, and again when it comes back', async (t) => {
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const w = await world(t, { api });
  assert.equal(events(w, 'connection_error').length, 1);
  assert.deepEqual(events(w, 'connection_error')[0].data, {
    connection: 'Example Credit Union',
    code: 'con.auth',
    message:
      'Authentication failed for Example Credit Union. Sign in again on the SimpleFIN Bridge.',
    text: 'SimpleFIN : Example Credit Union demande votre attention. Authentication failed for Example Credit Union. Sign in again on the SimpleFIN Bridge.',
  });
  await cycle(w);
  assert.equal(events(w, 'connection_error').length, 1);
  const errlist = api.body.errlist;
  api.body.errlist = [];
  await cycle(w);
  api.body.errlist = errlist;
  await cycle(w);
  assert.equal(events(w, 'connection_error').length, 2);
});

test('a restart fires nothing twice', async (t) => {
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const first = await createWorld({ api, config: { ...CONFIG, low_balance_threshold: '1000' } });
  await createAll(first);
  api.body.accounts[0]['available-balance'] = '100';
  await cycle(first);
  assert.equal(first.fake.sceneEvents.length, 2);
  await first.app.stop();
  const w = await world(t, {
    api,
    config: { ...first.fake.config },
    devices: first.fake.devices,
    dataDir: first.dataDir,
    clock: createClock(first.clock.time + 4 * HOUR),
  });
  assert.equal(w.fake.sceneEvents.length, 0);
});

test('devices: currency units, a currency without unit, the name given in Gladys', async (t) => {
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const w = await world(t, { api, config: { ...CONFIG, language: 'en' } });
  const checking = deviceNamed(w, 'Everyday Checking');
  assert.equal(checking.features[0].unit, 'dollar');
  assert.equal(checking.model, 'SimpleFIN · Example Bank');
  const cad = deviceNamed(w, 'Toronto Savings');
  assert.equal(cad.features[0].unit, undefined);
  assert.equal(cad.features[0].name, 'Balance (CAD)');
  await createAll(w);
  assert.equal(last(w, 'Rewards Card', 'available'), -842.1);
  assert.equal(last(w, 'Flyer Miles', 'currency'), 'flight-miles');
});

test('a new setup token is claimed, the old one forgotten', async (t) => {
  const w = await world(t);
  const other = 'https://bridge.example.com/simplefin/claim/OTHER';
  const token = Buffer.from(other).toString('base64');
  const original = w.api.request;
  w.api.request = async (url, options) =>
    url === other
      ? { status: 200, headers: {}, body: 'https://u2:s2@bridge.example.com/simplefin' }
      : original(url, options);
  w.monitor.request = w.api.request;
  await w.fake.configUpdated({ setup_token: token });
  assert.equal(w.fake.config.access_url, 'https://u2:s2@bridge.example.com/simplefin');
  assert.equal(w.fake.config.token_fingerprint, tokenFingerprint(token));
});

test('a claim that failed for a passing reason is tried again at the next cycle', async (t) => {
  const api = createApi();
  api.down = 'network';
  const w = await world(t, { api });
  assert.match(w.fake.connectionStatus.message.en, /does not answer/);
  api.down = false;
  await cycle(w, 1);
  assert.equal(w.fake.config.access_url, ACCESS_URL);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
});

test('two saves in a row claim the token once', async (t) => {
  const w = await world(t, { config: {} });
  await Promise.all([
    w.fake.configUpdated({ setup_token: SETUP_TOKEN }),
    w.fake.configUpdated({ setup_token: SETUP_TOKEN, language: 'en' }),
  ]);
  assert.equal(w.api.claims(), 1);
  assert.equal(w.fake.config.access_url, ACCESS_URL);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a refused new token keeps the access in place reading, and says so', async (t) => {
  const w = await world(t);
  const refused = Buffer.from('https://bridge.example.com/simplefin/claim/USED').toString('base64');
  const original = w.api.request;
  w.api.request = async (url, options) =>
    url.endsWith('/claim/USED')
      ? { status: 403, headers: {}, body: 'Forbidden' }
      : original(url, options);
  w.monitor.request = w.api.request;
  await w.fake.configUpdated({ setup_token: refused });
  assert.match(w.fake.connectionStatus.message.en, /refused the setup token/);
  // The form came back without the internal keys: the access is stored again.
  assert.equal(w.fake.config.access_url, ACCESS_URL);
  const reads = w.api.reads();
  await cycle(w);
  assert.equal(w.api.reads(), reads + 1, 'the old access still reads');
});

test('a new token whose claim failed for a passing reason is tried again', async (t) => {
  const w = await world(t);
  const other = 'https://bridge.example.com/simplefin/claim/LATER';
  const token = Buffer.from(other).toString('base64');
  let up = false;
  const original = w.api.request;
  w.api.request = async (url, options) => {
    if (url !== other) {
      return original(url, options);
    }
    if (!up) {
      throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    }
    return { status: 200, headers: {}, body: 'https://u3:s3@bridge.example.com/simplefin' };
  };
  w.monitor.request = w.api.request;
  await w.fake.configUpdated({ setup_token: token });
  assert.equal(w.fake.connectionStatus.connected, false);
  up = true;
  await cycle(w);
  assert.equal(w.fake.config.access_url, 'https://u3:s3@bridge.example.com/simplefin');
  assert.equal(w.monitor.claimProblem, null);
});
