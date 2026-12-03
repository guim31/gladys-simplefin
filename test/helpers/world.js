// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake SimpleFIN Bridge
// serving the answers recorded on the public demo of the Bridge
// (test/fixtures/simplefin), a manual clock, a temporary /data, and the
// integration wired on top through registerHandlers. Nothing touches the
// network.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { Store } from '../../src/store.js';

process.env.LOG_LEVEL ??= 'silent';
process.env.TZ = 'America/New_York';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));

export const CLAIM_URL = 'https://bridge.example.com/simplefin/claim/TEST-0123456789ABCDEF';
export const SETUP_TOKEN = Buffer.from(CLAIM_URL).toString('base64');
export const ACCESS_URL = 'https://user-0000:secret-0000@bridge.example.com/simplefin';
export const AUTHORIZATION = `Basic ${Buffer.from('user-0000:secret-0000').toString('base64')}`;
export const ACCOUNTS_ROUTE = '/simplefin/accounts?version=2&balances-only=1';
export const CONFIG = { setup_token: SETUP_TOKEN };

// The demo answers were recorded on 2026-12-03 (their balance date: 2026-12-04 00:00 UTC).
export const START = Date.parse('2026-12-03T09:00:00-05:00');

/**
 * Fake SimpleFIN Bridge. `api.down`: 'network', a status (402, 403, 500) or
 * false. `api.body` is the Account Set served (the demo one by default).
 */
export function createApi(body = fixture('simplefin/accounts-demo.json')) {
  const api = {
    down: false,
    body,
    claimed: false,
    requests: [],

    async request(input, options = {}) {
      const url = new URL(input);
      const method = options.method ?? 'GET';
      const route = `${url.pathname}${url.search}`;
      api.requests.push({ route, method, options, url: input });
      if (api.down === 'network') {
        throw Object.assign(new Error('getaddrinfo ENOTFOUND bridge.example.com'), {
          code: 'ENOTFOUND',
        });
      }
      if (input === CLAIM_URL && method === 'POST') {
        if (api.claimed) {
          return { status: 403, headers: {}, body: 'Forbidden (was it already claimed?)' };
        }
        api.claimed = true;
        return { status: 200, headers: {}, body: ACCESS_URL };
      }
      if (api.down) {
        return { status: api.down, headers: {}, body: 'Error' };
      }
      if (route === ACCOUNTS_ROUTE && method === 'GET') {
        if (options.headers?.authorization !== AUTHORIZATION) {
          return { status: 403, headers: {}, body: 'Forbidden' };
        }
        return { status: 200, headers: {}, body: JSON.stringify(api.body) };
      }
      return { status: 404, headers: {}, body: 'Not found' };
    },

    /** The account reads so far. */
    reads() {
      return api.requests.filter((request) => request.route === ACCOUNTS_ROUTE).length;
    },
    claims() {
      return api.requests.filter((request) => request.method === 'POST').length;
    },
  };
  return api;
}

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {object} [options.api] from createApi
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = CONFIG,
  devices = [],
  api = createApi(),
  connect = true,
  clock = createClock(),
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-simplefin-')),
  timers = false,
} = {}) {
  const gladys = createFakeGladys({ config: { ...config }, devices });
  const store = new Store(dataDir);
  const app = registerHandlers(gladys, {
    store,
    request: api.request,
    timers,
    now: clock.now,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.monitor.running;
  }
  return { gladys, fake: gladys.fake, app, monitor: app.monitor, api, clock, store, dataDir };
}

/** Create discovered devices in Gladys, as the user would (all, or those matching). */
export async function createAll(world, filter = () => true) {
  const devices = world.fake.discoveredDevices.filter(filter);
  for (const device of devices) {
    await world.fake.deviceCreated(device);
  }
  return devices;
}

/** The discovered device of an account, by its name at the Bridge. */
export const deviceNamed = (world, name) =>
  world.fake.discoveredDevices.find((device) => device.name === name);

/** External id of one feature of a device. */
export const featureId = (device, key) =>
  device.features.find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** Run one refresh cycle, `hours` later. */
export async function cycle(world, hours = 4) {
  world.clock.advance(hours * 60 * 60 * 1000);
  await world.monitor.runCycle();
}

/**
 * Capture the integration's log lines at `level` and above (LOG_LEVEL is read
 * at every call). Returns the lines as `{ level, text }`.
 */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
