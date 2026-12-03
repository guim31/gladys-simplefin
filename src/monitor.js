// -----------------------------------------------------------------------------
// The monitor: claims the setup token once, reads the balances every
// `refresh_interval` hours, publishes the devices and their states, fires the
// scene triggers and serves the widget and the actions.
//
// Quota: the SimpleFIN Bridge expects 24 requests a day at most, and disables
// an access that goes well beyond. Every request to /accounts is counted
// under /data over a sliding 24 hours: past the budget, nothing is asked
// until the oldest request is a day old, whatever asks (timer, scan, test
// button). Scene actions and the widget never ask: they use the last reading.
//
// Devices are published with should_poll: false: the container runs its own
// timer (hours, beyond what the core can poll). Only the devices added in
// Gladys get states, the triggers, and a place in the widget and the actions.
//
// Money is private: the logs only ever hold counts and states, never an
// amount, an account name, the token or the Access URL.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { INTERNAL_KEYS } from './config.js';
import { buildDevice, deviceIds, statesOf } from './devices.js';
import {
  AccessRevokedError,
  BadTokenError,
  ClaimRefusedError,
  PaymentRequiredError,
  claim,
  fetchAccounts,
  readToken,
  tokenFingerprint,
} from './simplefin.js';
import { ALL_CONNECTIONS, PHRASES, STATUS, formatAmount, render } from './texts.js';

const logger = createLogger({ name: 'simplefin' });

export const WIDGET_KEY = 'balances';
export const TRIGGERS = { LOW: 'low_balance', CONNECTION: 'connection_error' };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DAILY_BUDGET = 24;

export const DEFAULT_TIMINGS = {
  heartbeatMs: 12 * HOUR,
  // requestWidgetRefresh is rate-limited to one call every 10 s by the core.
  widgetRefreshMs: 10000,
  // A test button pressed twice does not spend two requests.
  minGapMs: 10 * MINUTE,
  // After a failure, the next attempt comes sooner than the interval.
  retryMs: 30 * MINUTE,
};

/** The problems that need the user (a new token, a payment), not a retry. */
const USER_PROBLEMS = ['noToken', 'badToken', 'claimRefused', 'revoked', 'payment'];

export class Monitor {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK fake)
   * @param {object} options.store see src/store.js
   * @param {Function} [options.request] httpRequest (the tests pass a fake Bridge)
   * @param {boolean} [options.timers] false: no background timer (tests drive the cycles)
   * @param {Function} [options.now] clock in ms
   * @param {object} [options.timings] overrides of DEFAULT_TIMINGS
   */
  constructor({ gladys, store, request, timers = true, now, timings }) {
    this.gladys = gladys;
    this.store = store;
    this.request = request;
    this.timers = timers;
    this.now = now ?? (() => Date.now());
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.config = null;
    this.accessUrl = null;
    this.data = emptyData();
    this.saved = null;
    this.snapshot = null;
    this.problem = null;
    this.lastSuccessAt = null;
    this.discovered = null;
    this.statusMessage = undefined;
    this.cycleTimer = null;
    this.retryTimer = null;
    this.running = null;
    this.lastRefreshAt = -Infinity;
    this.refreshTimer = null;
    this.signature = null;
    this.stopped = false;
    this.unsavedAccess = null;
    // Keys of the failures already logged, so a repeated one is not logged again.
    this.failing = new Set();
  }

  /** Log a failure once (warn or error), then at debug until `recovered(key)`. */
  failed(key, level, message) {
    if (this.failing.has(key)) {
      logger.debug(message);
      return;
    }
    this.failing.add(key);
    logger[level](message);
  }

  /** One line when a failure logged by `failed(key)` is over. */
  recovered(key, message) {
    if (this.failing.delete(key)) {
      logger.info(message);
    }
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    const saved = await this.store.load();
    if (saved?.version === 1) {
      this.data = {
        ...emptyData(),
        requests: Array.isArray(saved.requests) ? saved.requests.filter(Number.isFinite) : [],
        below: saved.below && typeof saved.below === 'object' ? saved.below : {},
        threshold: typeof saved.threshold === 'number' ? saved.threshold : null,
        issues: Array.isArray(saved.issues) ? saved.issues.map(String) : [],
      };
    }
    this.saved = JSON.stringify(this.data);
    logger.info(`Started: SimpleFIN read every ${config.refreshHours} h`);
    await this.configure(config);
    this.schedule();
    this.runCycle();
  }

  /**
   * The Access URL: the one stored, or claimed now from a new setup token.
   * Serialized: two saves in a row must not claim the same token twice (the
   * second claim would be refused, 403).
   */
  configure(config) {
    const run = (this.configuring ?? Promise.resolve()).then(() => this.doConfigure(config));
    this.configuring = run.catch(() => {});
    return run;
  }

  async doConfigure(config) {
    this.config = config;
    if (config.accessUrl && config.fingerprint && !this.claimed) {
      this.claimed = { url: config.accessUrl, fingerprint: config.fingerprint };
    }
    this.accessUrl = config.accessUrl || this.claimed?.url || null;
    this.problem = null;
    this.claimProblem = null;
    if (config.invalidThreshold) {
      logger.warn('The low balance threshold is not a number: the trigger is off');
    }
    if (!config.setupToken) {
      if (!this.accessUrl) {
        this.problem = 'noToken';
      }
      return;
    }
    const fingerprint = tokenFingerprint(config.setupToken);
    if (fingerprint === this.claimed?.fingerprint) {
      // Claimed already (stored, or waiting to be stored).
      this.accessUrl = this.claimed.url;
      return;
    }
    const token = readToken(config.setupToken);
    let accessUrl = token?.accessUrl;
    let problem = token ? null : 'badToken';
    if (!token) {
      logger.warn('The setup token is not a SimpleFIN setup token');
    } else if (!accessUrl) {
      try {
        accessUrl = await claim(token.claimUrl, this.request);
        logger.info('Setup token claimed');
      } catch (err) {
        problem = problemOf(err);
        logger.warn(`Claiming the setup token failed: ${err.message}`);
      }
    }
    if (problem) {
      if (this.accessUrl) {
        // The access already in place keeps working; the status tells the problem.
        this.claimProblem = problem;
      } else {
        this.problem = problem;
      }
      return;
    }
    this.accessUrl = accessUrl;
    // Another access may show other accounts: the old snapshot goes.
    this.snapshot = null;
    this.signature = null;
    this.discovered = null;
    this.claimed = { url: accessUrl, fingerprint };
    this.unsavedAccess = { url: accessUrl, fingerprint };
    await this.saveAccess();
  }

  /** Keeps the Access URL in the internal configuration (retried at each cycle). */
  async saveAccess() {
    if (!this.unsavedAccess) {
      return;
    }
    try {
      await this.gladys.setConfig({
        [INTERNAL_KEYS.ACCESS_URL]: this.unsavedAccess.url,
        [INTERNAL_KEYS.FINGERPRINT]: this.unsavedAccess.fingerprint,
      });
      this.config = {
        ...this.config,
        accessUrl: this.unsavedAccess.url,
        fingerprint: this.unsavedAccess.fingerprint,
      };
      this.unsavedAccess = null;
      this.recovered('save', 'The SimpleFIN access is stored');
    } catch (err) {
      // A claimed token cannot be claimed again: kept in memory meanwhile.
      this.failed('save', 'error', `Storing the SimpleFIN access failed: ${err.message}`);
    }
  }

  /** Reconnection: Gladys may have restarted, publish everything again. */
  async resync(config) {
    if (connectionOf(config) !== connectionOf(this.config)) {
      await this.reconfigure(config);
      return;
    }
    this.config = { ...config, accessUrl: this.config.accessUrl || config.accessUrl };
    this.discovered = null;
    await this.saveAccess();
    await this.publishDiscovered();
    this.statusMessage = undefined;
    await this.updateConnectionStatus();
    this.gladys.forgetPublishedStates?.();
    await this.publishStates();
    this.requestRefresh();
  }

  async reconfigure(newConfig) {
    await this.running;
    // The internal keys may be missing from the form: the ones known stay.
    const config = {
      ...newConfig,
      accessUrl: newConfig.accessUrl || this.config?.accessUrl || '',
      fingerprint: newConfig.fingerprint || this.config?.fingerprint || '',
    };
    this.failing.delete('simplefin');
    logger.info('Configuration saved');
    const previous = this.accessUrl;
    const hadProblem = this.problem !== null || this.quotaHit;
    await this.configure(config);
    if (!newConfig.accessUrl && this.claimed && !this.unsavedAccess) {
      // The saved form came back without the internal keys: stored again, to
      // survive a restart (the token cannot be claimed twice).
      this.unsavedAccess = { ...this.claimed };
      await this.saveAccess();
    }
    // The language may have changed: the names of the next devices with it.
    this.discovered = null;
    this.schedule();
    if (this.accessUrl && (this.accessUrl !== previous || !this.snapshot || hadProblem)) {
      await this.runCycle();
    } else {
      // Same access: no request spent, the new settings apply to the last reading.
      await this.publishDiscovered();
      await this.publishStates();
      await this.checkLowBalances();
      this.persist();
      await this.updateConnectionStatus();
    }
    this.requestRefresh();
  }

  async stop() {
    this.stopped = true;
    clearInterval(this.cycleTimer);
    clearTimeout(this.retryTimer);
    clearTimeout(this.refreshTimer);
    this.cycleTimer = null;
    await this.running?.catch(() => {});
    await this.store.flush();
  }

  schedule() {
    if (!this.timers || this.stopped) {
      return;
    }
    clearInterval(this.cycleTimer);
    this.cycleTimer = setInterval(() => this.runCycle(), this.config.refreshHours * HOUR);
    this.cycleTimer.unref?.();
  }

  /** One attempt sooner than the interval, after a failure that may pass. */
  scheduleRetry() {
    if (!this.timers || this.stopped || this.retryTimer) {
      return;
    }
    if (this.timings.retryMs >= this.config.refreshHours * HOUR) {
      return;
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.runCycle();
    }, this.timings.retryMs);
    this.retryTimer.unref?.();
  }

  // --- Quota ------------------------------------------------------------------

  /** The requests of the last 24 hours. */
  recentRequests() {
    const since = this.now() - DAY;
    // Entries "in the future" stay: after the clock goes back, they still count.
    this.data.requests = this.data.requests.filter((at) => at > since);
    return this.data.requests;
  }

  budgetLeft() {
    return DAILY_BUDGET - this.recentRequests().length;
  }

  // --- Devices ----------------------------------------------------------------

  /** The accounts of the last snapshot: [{ account, ids }]. */
  entries() {
    return (this.snapshot?.accounts ?? []).map((account) => ({
      account,
      ids: deviceIds(this.gladys, account.key),
    }));
  }

  isCreated(externalId) {
    return (this.gladys.devices ?? []).some((device) => device.external_id === externalId);
  }

  /** The accounts whose device is added in Gladys, with the name given there. */
  created() {
    return this.entries()
      .map((entry) => ({
        ...entry,
        device: (this.gladys.devices ?? []).find((d) => d.external_id === entry.ids.device),
      }))
      .filter((entry) => entry.device)
      .map(({ account, ids, device }) => ({ account, ids, name: device.name || account.name }));
  }

  /** Whether an external id is a device of this integration. */
  owns(externalId) {
    return this.entries().some((entry) => entry.ids.device === externalId);
  }

  // --- Cycles -----------------------------------------------------------------

  runCycle() {
    if (this.running || this.stopped) {
      return this.running;
    }
    this.running = this.cycle()
      .catch((err) => this.failed('cycle', 'error', `Refresh cycle failed: ${err.message}`))
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  async cycle() {
    await this.saveAccess();
    const claimFailed = !this.accessUrl && !USER_PROBLEMS.includes(this.problem);
    if (this.config?.setupToken && (claimFailed || this.claimProblem === 'unreachable')) {
      // The claim failed for a passing reason (network, 5xx): try it again.
      await this.configure(this.config);
      if (!this.accessUrl) {
        this.scheduleRetry();
      }
    }
    if (!this.accessUrl || USER_PROBLEMS.includes(this.problem)) {
      await this.updateConnectionStatus();
      return;
    }
    if (this.budgetLeft() <= 0) {
      this.failed('quota', 'warn', 'Daily request budget of SimpleFIN used up: reading skipped');
      this.quotaHit = true;
      await this.updateConnectionStatus();
      return;
    }
    this.quotaHit = false;
    this.recovered('quota', 'Daily request budget of SimpleFIN available again');
    this.data.requests.push(this.now());
    this.persist();
    try {
      this.snapshot = await fetchAccounts(this.accessUrl, this.request);
      this.problem = null;
      this.lastSuccessAt = this.now();
      this.recovered('simplefin', 'SimpleFIN answers again');
    } catch (err) {
      this.problem = problemOf(err);
      this.failed('simplefin', 'warn', `Reading SimpleFIN failed: ${err.message}`);
      if (!USER_PROBLEMS.includes(this.problem)) {
        this.scheduleRetry();
      }
      await this.updateConnectionStatus();
      return;
    }
    logger.debug(
      `Refresh cycle: ${this.snapshot.accounts.length} accounts, ${this.snapshot.errors.length} messages`,
    );
    this.recovered('cycle', 'Refresh cycles work again');
    this.logBridgeErrors();
    await this.publishDiscovered();
    await this.publishStates();
    await this.checkLowBalances();
    await this.checkConnectionErrors();
    this.persist();
    await this.updateConnectionStatus();
    const signature = JSON.stringify(this.snapshot);
    if (signature !== this.signature) {
      this.signature = signature;
      this.requestRefresh();
    }
  }

  /** Writes /data when something kept there changed, not at every cycle. */
  persist() {
    const saved = JSON.stringify(this.data);
    if (saved !== this.saved) {
      this.saved = saved;
      this.store.save(this.data);
    }
  }

  /** The codes of the Bridge messages, when they change (no text: names of banks). */
  logBridgeErrors() {
    const codes = [...new Set(this.snapshot.errors.map((error) => error.code))].sort().join(', ');
    if (codes === (this.bridgeCodes ?? '')) {
      return;
    }
    if (codes) {
      logger.warn(`SimpleFIN reports: ${codes}`);
    } else {
      logger.info('SimpleFIN reports no problem any more');
    }
    this.bridgeCodes = codes;
  }

  async publishDiscovered() {
    if (!this.config || !this.snapshot) {
      return;
    }
    const devices = this.entries().map(({ account }) =>
      buildDevice(this.gladys, account, this.config.language),
    );
    const signature = JSON.stringify(devices);
    if (signature === this.discovered) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.discovered = signature;
      this.recovered('discovery', 'Publishing the devices works again');
    } catch (err) {
      this.failed('discovery', 'warn', `Publishing the devices failed: ${err.message}`);
    }
  }

  async publishStates() {
    if (!this.snapshot) {
      return;
    }
    const states = this.created().flatMap(({ ids, account }) =>
      statesOf(ids, account, this.config.language),
    );
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.recovered('publish', 'Publishing the states works again');
    } catch (err) {
      // Sent again at the next cycle (the SDK forgets what Gladys refused).
      this.failed('publish', 'warn', `Publishing the states failed: ${err.message}`);
    }
  }

  /** The problem shown to the user, if any. */
  currentProblem() {
    return this.problem ?? this.claimProblem ?? (this.quotaHit ? 'quota' : null);
  }

  async updateConnectionStatus() {
    const problem = this.problem ?? this.claimProblem ?? null;
    const connected = problem === null && this.lastSuccessAt !== null;
    if (!connected && problem === null) {
      return; // not read yet
    }
    const message = problem ? render(STATUS, problem) : undefined;
    const key = JSON.stringify([connected, message]);
    if (key === this.statusMessage) {
      return;
    }
    this.statusMessage = key;
    await this.gladys.setConnectionStatus(connected, message).catch(() => {
      this.statusMessage = undefined; // sent again next time
    });
  }

  // --- Scene triggers -----------------------------------------------------------

  /**
   * `low_balance`: the available balance of an added account goes below the
   * threshold. Once per crossing: armed again when it goes back above. The
   * first reading of an account (or of a new threshold) is the starting point.
   */
  async checkLowBalances() {
    const threshold = this.config.threshold;
    if (threshold !== this.data.threshold) {
      this.data.threshold = threshold;
      this.data.below = {};
    }
    if (threshold === null || !this.snapshot) {
      return;
    }
    const language = this.config.language;
    for (const { account, ids, name } of this.created()) {
      const below = account.available < threshold;
      const previous = this.data.below[account.key];
      if (previous === undefined || previous === below || !below) {
        this.data.below[account.key] = below;
        continue;
      }
      const shown = (value) => formatAmount(value, account.currency, language);
      const sent = await this.fire(TRIGGERS.LOW, 'Low balance', {
        device: ids.device,
        account: name,
        balance: account.available,
        threshold,
        currency: account.currency.code,
        text: PHRASES[language].lowBalance({
          account: name,
          threshold: shown(threshold),
          balance: shown(account.available),
        }),
      });
      if (sent) {
        this.data.below[account.key] = true;
      }
    }
  }

  /**
   * `connection_error`: SimpleFIN reports a problem with a bank connection
   * (`con.*`, often a login to renew on the Bridge) or with the access
   * (`gen.*`). Once per problem while it lasts, kept under /data.
   */
  async checkConnectionErrors() {
    const language = this.config.language;
    const current = this.snapshot.errors.filter(
      (error) => error.code.startsWith('con.') || error.code.startsWith('gen.'),
    );
    const keys = new Set();
    for (const error of current) {
      const key = `${error.code}|${error.scope}`;
      keys.add(key);
      if (this.data.issues.includes(key)) {
        continue;
      }
      const connection = error.connection || ALL_CONNECTIONS[language];
      const sent = await this.fire(TRIGGERS.CONNECTION, `Connection error (${error.code})`, {
        connection,
        code: error.code,
        message: error.message,
        text: PHRASES[language].connectionError({ connection, message: error.message }),
      });
      if (sent) {
        this.data.issues.push(key);
      }
    }
    // A problem gone can fire again if it comes back.
    this.data.issues = this.data.issues.filter((key) => keys.has(key));
  }

  async fire(key, line, data) {
    // The kind only: names and amounts stay out of the logs.
    logger.info(`Scene trigger: ${line}`);
    try {
      await this.gladys.publishSceneEvent(key, data);
      this.recovered('scene', 'Scene triggers work again');
      return true;
    } catch (err) {
      this.failed('scene', 'warn', `Firing the scene trigger failed: ${err.message}`);
      return false;
    }
  }

  // --- Gladys events --------------------------------------------------------------

  async onDeviceCreated(device) {
    if (!this.owns(device?.external_id)) {
      return;
    }
    // The SDK forgot the states of the device: everything is published again.
    await this.publishStates();
    await this.checkLowBalances();
    this.persist();
    this.requestRefresh();
  }

  /** onPoll fallback: should_poll is false, a Gladys polling anyway gets the last states. */
  async poll(device) {
    if (this.owns(device?.external_id)) {
      await this.publishStates();
    }
  }

  /** A scan from the Discover tab: a reading only when there is none yet. */
  async scan() {
    if (!this.snapshot) {
      await this.runCycle();
    }
    this.discovered = null;
    await this.publishDiscovered();
  }

  /**
   * A reading now for the test button, unless the last one is under 10
   * minutes old. Resolves `{ fresh }`; the problem stays in `this.problem`.
   */
  async readNow() {
    await this.running;
    const last = this.data.requests.at(-1) ?? -Infinity;
    if (this.snapshot && this.now() - last < this.timings.minGapMs) {
      return { fresh: false };
    }
    await this.runCycle();
    return { fresh: true };
  }

  // --- Widget -------------------------------------------------------------------

  requestRefresh() {
    if (this.stopped) {
      return;
    }
    const now = this.now();
    const wait = this.lastRefreshAt + this.timings.widgetRefreshMs - now;
    if (wait <= 0) {
      this.lastRefreshAt = now;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } else if (this.timers && !this.refreshTimer) {
      this.refreshTimer = setTimeout(() => {
        this.refreshTimer = null;
        this.requestRefresh();
      }, wait);
      this.refreshTimer.unref?.();
    }
  }
}

/** What identifies the access and the reading pace of a configuration. */
const connectionOf = (config) => config && JSON.stringify([config.setupToken, config.refreshHours]);

/** The STATUS key of a failed claim or reading. */
export function problemOf(err) {
  if (err instanceof ClaimRefusedError) {
    return 'claimRefused';
  }
  if (err instanceof AccessRevokedError) {
    return 'revoked';
  }
  if (err instanceof PaymentRequiredError) {
    return 'payment';
  }
  if (err instanceof BadTokenError) {
    return 'badToken';
  }
  return 'unreachable';
}

function emptyData() {
  return { version: 1, requests: [], below: {}, threshold: null, issues: [] };
}
