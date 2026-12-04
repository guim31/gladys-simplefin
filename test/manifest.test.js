// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, INTERNAL_KEYS, LANGUAGES, REFRESH_INTERVALS } from '../src/config.js';
import { CONFIG_ACTION, SCENE_ACTIONS } from '../src/actions.js';
import { TRIGGERS, WIDGET_KEY } from '../src/monitor.js';
import { WIDGETS } from '../src/widgets.js';
import { CONFIG, createAll, createApi, createWorld, cycle, fixture } from './helpers/world.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// Every list of form fields the manifest can declare (same field grammar).
const allFields = [
  ...(manifest.config_schema ?? []),
  ...[
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ].flatMap((item) => item.fields ?? []),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

// The handlers the integration actually registers on the SDK.
const { gladys: registered, app } = await createWorld({ connect: false });
await app.stop();
const handlerKeys = (prefix) =>
  Object.keys(registered.handlers)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const field = (list, key) => list.find((entry) => entry.key === key);
const optionValues = (entry) => entry.options.map((option) => option.value);

test('identity: name, image, cover, cloud transport, category', () => {
  assert.equal(manifest.name, 'SimpleFIN');
  assert.equal(manifest.type, 'device');
  assert.match(manifest.docker_image, /^ghcr\.io\/guim31\/gladys-simplefin:/);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-simplefin/main/cover.png',
  );
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.deepEqual(manifest.categories, ['services']);
});

test('Gladys 5.3.0 at least: widgets, scene triggers and actions (5.1.0), catalog countries (5.3.0)', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
});

test('every manifest action, scene action and widget has its handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.actions), [CONFIG_ACTION]);
  assert.deepEqual(handlerKeys('action:'), [CONFIG_ACTION]);
  assert.deepEqual(keysOf(manifest.scene_actions), Object.values(SCENE_ACTIONS));
  assert.deepEqual(handlerKeys('sceneAction:'), Object.values(SCENE_ACTIONS));
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  assert.deepEqual(Object.keys(WIDGETS), [WIDGET_KEY]);
  assert.deepEqual(handlerKeys('widget:'), [WIDGET_KEY]);
});

test('the outputs of the scene actions are the declared ones', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  for (const action of manifest.scene_actions) {
    const { success, data } = await world.fake.sceneAction(action.key, {});
    assert.equal(success, true, action.key);
    assert.deepEqual(Object.keys(data.outputs).sort(), keysOf(action.outputs).sort(), action.key);
    for (const output of action.outputs) {
      assert.equal(typeof data.outputs[output.key], output.type, `${action.key}.${output.key}`);
    }
  }
});

test('the scene triggers fired are declared, with their fields and variables', async (t) => {
  assert.deepEqual(keysOf(manifest.scene_triggers), Object.values(TRIGGERS));
  const world = await createWorld({
    api: createApi(fixture('simplefin/accounts-mixed.json')),
    config: { ...CONFIG, low_balance_threshold: '1000' },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  world.api.body.accounts[0]['available-balance'] = '10';
  await cycle(world);
  assert.deepEqual(
    [...new Set(world.fake.sceneEvents.map((e) => e.key))].sort(),
    Object.values(TRIGGERS).sort(),
  );
  for (const event of world.fake.sceneEvents) {
    const trigger = field(manifest.scene_triggers, event.key);
    const keys = [...new Set([...keysOf(trigger.fields), ...keysOf(trigger.variables)])];
    assert.deepEqual(Object.keys(event.data).sort(), keys.sort(), `${event.key}: data keys`);
    for (const variable of trigger.variables) {
      assert.equal(typeof event.data[variable.key], variable.type, `${event.key}.${variable.key}`);
    }
    if (event.data.device) {
      assert.ok(world.fake.discoveredDevices.some((d) => d.external_id === event.data.device));
    }
  }
});

test('the device fields list the devices of the integration, never required', () => {
  const deviceFields = allFields.filter((entry) => entry.key === 'device');
  assert.equal(deviceFields.length, 2);
  for (const entry of deviceFields) {
    assert.equal(entry.type, 'select');
    assert.equal(entry.source, 'devices');
    assert.notEqual(entry.required, true);
  }
});

test('config_schema defaults and options are the ones of the code', () => {
  for (const entry of manifest.config_schema) {
    if (entry.default !== undefined) {
      assert.deepEqual(DEFAULT_CONFIG[entry.key], entry.default, entry.key);
    }
  }
  assert.deepEqual(
    Object.keys(DEFAULT_CONFIG).sort(),
    manifest.config_schema
      .filter((entry) => entry.type !== 'section')
      .map((entry) => entry.key)
      .sort(),
  );
  assert.equal(field(manifest.config_schema, 'setup_token').type, 'secret');
  assert.deepEqual(optionValues(field(manifest.config_schema, 'language')), LANGUAGES);
  assert.deepEqual(
    optionValues(field(manifest.config_schema, 'refresh_interval')),
    REFRESH_INTERVALS,
  );
  // The internal keys stay out of the form: never shown, never asked.
  for (const key of Object.values(INTERNAL_KEYS)) {
    assert.equal(field(manifest.config_schema, key), undefined, key);
  }
});

test('the widget settings are booleans the widget reads', () => {
  const [widget] = manifest.widgets;
  assert.deepEqual(keysOf(widget.settings), ['show_available', 'show_totals']);
  for (const setting of widget.settings) {
    assert.equal(setting.type, 'boolean');
    assert.equal(setting.default, true);
  }
});

test('section fields are purely presentational', () => {
  for (const section of manifest.config_schema.filter((entry) => entry.type === 'section')) {
    assert.equal(section.required, undefined);
    assert.equal(section.default, undefined);
    for (const link of section.links ?? []) {
      assert.match(link.url, /^https:\/\//);
    }
  }
});

test('no number field (the form has no step)', () => {
  assert.deepEqual(
    allFields.filter((entry) => entry.type === 'number'),
    [],
  );
});

test('actions: no field at all (the core applies no default, #3154 and #3155)', () => {
  for (const action of manifest.actions) {
    assert.equal(action.fields, undefined, action.key);
  }
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version);
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});

test('declaring catalog countries requires Gladys >= 5.3.0', () => {
  // the United States and Canada: the catalog of an instance located elsewhere
  // hides the integration from its browse views (the search still finds it).
  // Older cores reject the field as unknown, hence the minimum version.
  assert.deepEqual(manifest.countries, ['US', 'CA']);
  for (const code of manifest.countries) {
    assert.match(code, /^[A-Z]{2}$/);
  }
  const [major, minor] = manifest.gladys_version
    .match(/>=\s*(\d+)\.(\d+)\.\d+/)
    .slice(1)
    .map(Number);
  assert.ok(major > 5 || (major === 5 && minor >= 3), `got "${manifest.gladys_version}"`);
});
