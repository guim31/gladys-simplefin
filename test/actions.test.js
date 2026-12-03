// -----------------------------------------------------------------------------
// The configuration action `check_now` and the scene action `read_balances`:
// green (resolved) only for a real success, red (thrown, in the four
// languages) for every failure.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG,
  createAll,
  createApi,
  createWorld,
  deviceNamed,
  fixture,
} from './helpers/world.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const LANGS = ['en', 'fr', 'de', 'es'];

test('check_now: success, with the messages of SimpleFIN', async (t) => {
  const api = createApi(fixture('simplefin/accounts-mixed.json'));
  const w = await world(t, { api });
  w.clock.advance(60 * 60 * 1000);
  const ack = await w.fake.action('check_now', {});
  assert.equal(ack.success, true);
  assert.deepEqual(Object.keys(ack.data.message), LANGS);
  assert.match(ack.data.message.en, /SimpleFIN answers: 4 account\(s\)/);
  assert.match(ack.data.message.en, /Messages from SimpleFIN:\n• Authentication failed/);
});

test('check_now: failures are red, in the four languages', async (t) => {
  const none = await world(t, { config: {} });
  const ack = await none.fake.action('check_now', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Collez un jeton de configuration/);
  assert.deepEqual(Object.keys(ack.error), LANGS);

  const api = createApi();
  api.down = 'network';
  const down = await world(t, { api });
  const failed = await down.fake.action('check_now', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /SimpleFIN ne répond pas/);

  const revoked = await world(t);
  revoked.api.down = 403;
  revoked.clock.advance(60 * 60 * 1000);
  const refused = await revoked.fake.action('check_now', {});
  assert.equal(refused.success, false);
  assert.match(refused.error.fr, /désactivé sur SimpleFIN Bridge/);
});

test('read_balances: every added account, or one, without asking SimpleFIN', async (t) => {
  const w = await world(t, { config: { ...CONFIG, language: 'en' } });
  await createAll(w, (device) => device.name !== 'SimpleFIN Empty Account');
  const reads = w.api.reads();
  const ack = await w.fake.sceneAction('read_balances', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    text: 'Balances: SimpleFIN Savings $115,105.51, SimpleFIN Checking $25,584.47.',
    total: 140689.98,
    currency: 'USD',
  });
  const one = await w.fake.sceneAction('read_balances', {
    device: deviceNamed(w, 'SimpleFIN Checking').external_id,
  });
  assert.equal(one.data.outputs.text, 'Balances: SimpleFIN Checking $25,584.47.');
  assert.equal(w.api.reads(), reads);
});

test('read_balances: mixed currencies give no total; the name given in Gladys is used', async (t) => {
  const w = await world(t, {
    api: createApi(fixture('simplefin/accounts-mixed.json')),
    config: { ...CONFIG, language: 'en' },
  });
  const [checking] = await createAll(w, (device) => device.name === 'Everyday Checking');
  await createAll(w, (device) => device.name === 'Toronto Savings');
  await w.fake.deviceUpdated({ ...checking, name: 'Main account' });
  const ack = await w.fake.sceneAction('read_balances', {});
  assert.equal(ack.data.outputs.total, 0);
  assert.equal(ack.data.outputs.currency, '');
  assert.match(ack.data.outputs.text, /^Balances: Main account \$1,320.35, Toronto Savings/);
});

test('read_balances: failures are red', async (t) => {
  const w = await world(t);
  const empty = await w.fake.sceneAction('read_balances', {});
  assert.equal(empty.success, false);
  assert.match(empty.error.fr, /Aucun compte SimpleFIN/);

  const none = await world(t, { config: {} });
  const ack = await none.fake.sceneAction('read_balances', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Collez un jeton/);
});
