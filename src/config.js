// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
//
// Two keys live outside the schema (the free internal storage of the host
// API, never shown in the interface): `access_url`, the Access URL claimed
// from the setup token, and `token_fingerprint`, the SHA-256 of the setup
// token it came from, so a token is claimed once only.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Hours between two readings. The SimpleFIN Bridge expects 24 requests a day
// at most, and refreshes the banks about once a day.
export const REFRESH_INTERVALS = ['1', '2', '3', '4', '6', '12', '24'];

export const DEFAULT_CONFIG = {
  setup_token: '',
  refresh_interval: '4',
  low_balance_threshold: '',
  language: 'fr',
};

export const INTERNAL_KEYS = { ACCESS_URL: 'access_url', FINGERPRINT: 'token_fingerprint' };

const pick = (value, allowed, fallback) =>
  allowed.includes(String(value)) ? Number(value) : Number(fallback);

/**
 * A threshold typed by the user: "100", "-50", "1 000,50", "1,000.50".
 * `null` when empty or not a number.
 */
export function parseThreshold(text) {
  let value = String(text ?? '').replace(/[\s\u00a0\u202f'$€£]/g, '');
  if (value === '') {
    return null;
  }
  const comma = value.lastIndexOf(',');
  const dot = value.lastIndexOf('.');
  if (comma > dot) {
    // 1.000,50 or 100,5: the comma is the decimal mark.
    value = value.replace(/\./g, '').replace(',', '.');
  } else {
    value = value.replace(/,/g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(value)) {
    return null;
  }
  return Number(value);
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const typedThreshold = String(source.low_balance_threshold ?? '').trim();
  return {
    setupToken: String(source.setup_token ?? '').trim(),
    accessUrl: String(source[INTERNAL_KEYS.ACCESS_URL] ?? '').trim(),
    fingerprint: String(source[INTERNAL_KEYS.FINGERPRINT] ?? ''),
    refreshHours: pick(source.refresh_interval, REFRESH_INTERVALS, DEFAULT_CONFIG.refresh_interval),
    threshold: parseThreshold(typedThreshold),
    // A threshold typed but not understood, told apart from no threshold.
    invalidThreshold: typedThreshold !== '' && parseThreshold(typedThreshold) === null,
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
