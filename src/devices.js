// -----------------------------------------------------------------------------
// One Gladys device per SimpleFIN account (src/simplefin.js): its balance,
// its available balance (the balance when the bank gives none), its currency
// and the date of the balance, as the bank stamped it.
//
// The platform id is a hash of the connection id and the account id the
// Bridge gives (unique per connection, stable when the account is renamed,
// and revealing no account number). Every feature is read-only, with
// should_poll: false: the readings run in the container (src/monitor.js).
//
// Couples checked against the Gladys front in test/gladys-rules.test.js.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { NAMES, formatDate } from './texts.js';

export const DEVICE_TYPE = 'account';
export const FEATURE_KEYS = ['balance', 'available', 'currency', 'balance_date'];

// Display bounds only (the core never applies them), symmetric: a credit card
// or a loan has a negative balance.
const MAX_AMOUNT = 1e12;

const CURRENCY_UNITS = { USD: UNITS.DOLLAR, EUR: UNITS.EURO, GBP: UNITS.POUND_STERLING };

/** The Gladys unit of an amount in this currency, or undefined. */
export const unitOf = (currency) => (currency?.custom ? undefined : CURRENCY_UNITS[currency?.code]);

/** External ids of the device of an account and of its features. */
export function deviceIds(gladys, key) {
  const ids = gladys.externalIds(DEVICE_TYPE, key);
  return {
    device: ids.device,
    ...Object.fromEntries(FEATURE_KEYS.map((feature) => [feature, ids.feature(feature)])),
  };
}

const base = (name, externalId) => ({
  name,
  external_id: externalId,
  read_only: true,
  has_feedback: false,
});

/**
 * The discovery payload of an account.
 * @param {object} gladys
 * @param {object} account from parseAccountSet
 * @param {string} language of the feature names
 */
export function buildDevice(gladys, account, language = 'fr') {
  const ids = deviceIds(gladys, account.key);
  const names = NAMES[language] ?? NAMES.fr;
  const unit = unitOf(account.currency);
  // Without a Gladys unit for the currency, the name tells it.
  const suffix = unit ? '' : ` (${account.currency.code})`;
  const money = (key) => ({
    ...base(`${names[key]}${suffix}`, ids[key]),
    category: CATEGORIES.CURRENCY,
    type: TYPES.CURRENCY.DECIMAL,
    min: -MAX_AMOUNT,
    max: MAX_AMOUNT,
    keep_history: true,
    ...(unit ? { unit } : {}),
  });
  const text = (key) => ({
    ...base(names[key], ids[key]),
    category: CATEGORIES.TEXT,
    type: TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    keep_history: false,
  });
  return {
    name: account.name,
    external_id: ids.device,
    model: account.connection ? `SimpleFIN · ${account.connection}`.slice(0, 80) : 'SimpleFIN',
    should_poll: false,
    params: [],
    features: [money('balance'), money('available'), text('currency'), text('balance_date')],
  };
}

/** The states of an account, in the language of the configuration. */
export function statesOf(ids, account, language) {
  return [
    { device_feature_external_id: ids.balance, state: account.balance },
    { device_feature_external_id: ids.available, state: account.available },
    { device_feature_external_id: ids.currency, text: account.currency.code },
    ...(account.balanceDate
      ? [
          {
            device_feature_external_id: ids.balance_date,
            text: formatDate(account.balanceDate, language),
          },
        ]
      : []),
  ];
}
