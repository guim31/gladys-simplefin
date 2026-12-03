// -----------------------------------------------------------------------------
// The `balances` widget: what it shows before a reading, without account,
// with accounts (names given in Gladys, low badge, totals per currency), its
// settings, and the content budget of the core (validateWidgetContent).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { CONFIG, createAll, createApi, createWorld, fixture } from './helpers/world.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

async function content(w, options = {}) {
  const ack = await w.fake.widgetGet('balances', options);
  assert.equal(ack.success, true);
  const value = ack.data.content;
  assert.doesNotThrow(() => validateWidgetContent(value));
  return value;
}

const types = (value) => value.components.map((component) => component.type);

test('not configured, then no account added', async (t) => {
  const none = await world(t, { config: {} });
  const empty = await content(none, { language: 'fr' });
  assert.deepEqual(empty.components, [
    { type: 'text', variant: 'heading', text: "Configurez l'intégration" },
  ]);
  const w = await world(t);
  const added = await content(w, { language: 'de' });
  assert.equal(added.components[0].text, 'Füge deine Konten hinzu');
});

test('the accounts, the low badge, the totals per currency and the caption', async (t) => {
  const w = await world(t, {
    api: createApi(fixture('simplefin/accounts-mixed.json')),
    config: { ...CONFIG, low_balance_threshold: '1500' },
  });
  const [checking] = await createAll(w);
  await w.fake.deviceUpdated({ ...checking, name: 'Main account' });
  const value = await content(w, { language: 'en' });
  assert.deepEqual(types(value), ['card-list', 'status', 'text']);
  const [list, status, caption] = value.components;
  assert.deepEqual(list.items[0], {
    title: 'Main account',
    subtitle: '$1,520.35 · $1,320.35 available',
    badge: { text: 'Low', color: 'danger' },
  });
  assert.equal(list.items[1].subtitle, '-$842.10');
  assert.equal(list.items[2].badge, undefined);
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Total USD', '$678.25'],
      ['Total CAD', 'CA$3,200.00'],
      ['Total flight-miles', '12,000 flight-miles'],
    ],
  );
  assert.match(caption.text, /^SimpleFIN · Read .* · 1 message\(s\) from SimpleFIN$/);
});

test('the settings hide the available balance and the totals', async (t) => {
  const w = await world(t, { api: createApi(fixture('simplefin/accounts-mixed.json')) });
  await createAll(w);
  const value = await content(w, {
    language: 'en',
    settings: { show_available: false, show_totals: false },
  });
  assert.deepEqual(types(value), ['card-list', 'text']);
  assert.equal(value.components[0].items[0].subtitle, '$1,520.35');
});

test('SimpleFIN down after a reading: the last balances, and the problem in the caption', async (t) => {
  const w = await world(t);
  await createAll(w);
  w.api.down = 'network';
  w.clock.advance(4 * 60 * 60 * 1000);
  await w.monitor.runCycle();
  const value = await content(w, { language: 'es' });
  assert.equal(value.components[0].items.length, 3);
  assert.match(value.components.at(-1).text, /SimpleFIN no responde$/);
});

test('a device added or renamed asks the widget to refresh', async (t) => {
  const w = await world(t);
  const before = w.fake.widgetRefreshes.length;
  w.clock.advance(60 * 1000);
  const [device] = await createAll(w, (d) => d.name === 'SimpleFIN Savings');
  w.clock.advance(60 * 1000);
  await w.fake.deviceUpdated({ ...device, name: 'Savings' });
  assert.ok(w.fake.widgetRefreshes.length >= before + 2);
});
