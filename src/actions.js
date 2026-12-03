// -----------------------------------------------------------------------------
// The scene action `read_balances` and the configuration action `check_now`.
//
// Gladys shows in green what a handler resolves and in red what it throws:
// every failure throws an ActionFailure carrying the four languages.
// The scene action never asks SimpleFIN (quota): it reads the last reading.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { PHRASES, STATUS, formatAmount, formatDate, render } from './texts.js';

const logger = createLogger({ name: 'simplefin-actions' });

export const SCENE_ACTIONS = { BALANCES: 'read_balances' };
export const CONFIG_ACTION = 'check_now';

export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** The problem of the monitor as a failure, or null. */
function failureOf(monitor) {
  const problem = monitor.problem ?? (monitor.quotaHit ? 'quota' : null);
  return problem ? new ActionFailure(render(STATUS, problem)) : null;
}

/**
 * Scene action: the balances of the accounts added in Gladys (or of one), as
 * a sentence. Outputs `text`, `total` (the sum when every account shares a
 * currency, 0 otherwise) and `currency` (empty when they do not).
 */
export async function readBalances(monitor, fields = {}) {
  await monitor.running;
  const language = monitor.config?.language ?? 'fr';
  if (!monitor.snapshot) {
    // The last reading is enough for a sentence; without one, the reason.
    throw failureOf(monitor) ?? new ActionFailure(render(STATUS, 'unreachable'));
  }
  if (monitor.problem && monitor.problem !== 'unreachable') {
    // A refused access or payment: the last balances may be wrong by now.
    throw failureOf(monitor);
  }
  const wanted = fields.device ? String(fields.device) : null;
  const accounts = monitor.created().filter(({ ids }) => wanted === null || ids.device === wanted);
  if (accounts.length === 0) {
    throw new ActionFailure(
      Object.fromEntries(Object.entries(PHRASES).map(([lang, p]) => [lang, p.noAccount])),
    );
  }
  const list = accounts
    .map(
      ({ name, account }) =>
        `${name} ${formatAmount(account.available, account.currency, language)}`,
    )
    .join(', ');
  const currencies = new Set(accounts.map(({ account }) => account.currency.code));
  const single = currencies.size === 1 && !accounts[0].account.currency.custom;
  const total = single
    ? Math.round(accounts.reduce((sum, { account }) => sum + account.available, 0) * 100) / 100
    : 0;
  return {
    text: PHRASES[language].balances({ list }),
    total,
    currency: single ? accounts[0].account.currency.code : '',
  };
}

/** Configuration action: a reading now (quota permitting), and what SimpleFIN answered. */
export async function checkNow(monitor) {
  const { fresh } = await monitor.readNow();
  const failure = failureOf(monitor);
  if (failure || !monitor.snapshot) {
    logger.info(`Connection test: failed (${monitor.problem ?? 'quota'})`);
    throw failure ?? new ActionFailure(render(STATUS, 'unreachable'));
  }
  logger.info('Connection test: SimpleFIN answers');
  const { accounts, errors } = monitor.snapshot;
  return Object.fromEntries(
    Object.keys(STATUS).map((language) => {
      const text = STATUS[language];
      const date = formatDate(monitor.lastSuccessAt, language);
      const lines = [text.summary({ accounts: accounts.length, date })];
      if (!fresh) {
        lines.push(text.cached({ date }));
      }
      if (errors.length > 0) {
        lines.push(text.bridgeErrors, ...errors.slice(0, 5).map((error) => `• ${error.message}`));
      }
      return [language, lines.join('\n')];
    }),
  );
}
