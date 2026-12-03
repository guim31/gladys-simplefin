// -----------------------------------------------------------------------------
// SimpleFIN protocol client (https://www.simplefin.org/protocol.html):
//
//   setup token  base64 of a claim URL, given once by the user;
//   claim        POST on that URL (empty body) → the Access URL, which carries
//                Basic credentials (https://user:pass@host/simplefin). A setup
//                token can be claimed only once: a second claim is a 403;
//   accounts     GET <access>/accounts?version=2&balances-only=1 → the Account
//                Set: accounts, connections and errors (`errlist`).
//
// The Access URL is the secret: it never reaches a log or an error message
// (the credentials are sent as an Authorization header, never in the URL).
// Every request goes through `request` (src/http.js: HTTPS only).
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';
import { httpRequest } from './http.js';

export class BadTokenError extends Error {
  constructor() {
    super('The setup token is not a SimpleFIN setup token');
    this.name = 'BadTokenError';
  }
}

/** 403 on the claim: already claimed, or compromised. */
export class ClaimRefusedError extends Error {
  constructor() {
    super('SimpleFIN refused the setup token (already claimed?)');
    this.name = 'ClaimRefusedError';
  }
}

/** 403 on /accounts: the access was disabled by the user, or by the Bridge. */
export class AccessRevokedError extends Error {
  constructor() {
    super('SimpleFIN refused the access (HTTP 403)');
    this.name = 'AccessRevokedError';
  }
}

/** 402 on /accounts: the SimpleFIN Bridge subscription is over. */
export class PaymentRequiredError extends Error {
  constructor() {
    super('SimpleFIN asks for payment (HTTP 402)');
    this.name = 'PaymentRequiredError';
  }
}

export class BridgeError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BridgeError';
  }
}

const httpsUrl = (text) => {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
};

/**
 * What the user pasted: a setup token (base64 of an https claim URL) or,
 * for someone moving from another app, an Access URL itself.
 * @returns {{ claimUrl: string } | { accessUrl: string } | null}
 */
export function readToken(text) {
  const value = String(text ?? '').replace(/\s+/g, '');
  if (value === '') {
    return null;
  }
  const direct = httpsUrl(value);
  if (direct) {
    return direct.username && direct.password ? { accessUrl: value } : null;
  }
  if (!/^[A-Za-z0-9+/_-]+=*$/.test(value)) {
    return null;
  }
  const decoded = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
    .toString('utf8')
    .trim();
  const claim = httpsUrl(decoded);
  if (!claim || claim.username || claim.password) {
    return null;
  }
  return { claimUrl: claim.href };
}

/** A fingerprint of the pasted token, kept to know it was claimed (never the token). */
export const tokenFingerprint = (text) =>
  createHash('sha256')
    .update(String(text ?? '').replace(/\s+/g, ''))
    .digest('hex');

/**
 * The parts of an Access URL: its base without credentials and the
 * Authorization header. Throws BadTokenError when it is not one.
 */
export function parseAccessUrl(accessUrl) {
  const url = httpsUrl(String(accessUrl ?? '').trim());
  if (!url || !url.username || !url.password) {
    throw new BadTokenError();
  }
  let credentials;
  try {
    credentials = `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`;
  } catch {
    throw new BadTokenError();
  }
  return {
    base: `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`,
    authorization: `Basic ${Buffer.from(credentials).toString('base64')}`,
  };
}

/**
 * Exchanges a claim URL for an Access URL.
 * @param {string} claimUrl
 * @param {Function} [request]
 */
export async function claim(claimUrl, request = httpRequest) {
  const response = await request(claimUrl, { method: 'POST' });
  if (response.status === 403) {
    throw new ClaimRefusedError();
  }
  if (response.status < 200 || response.status >= 300) {
    throw new BridgeError(`SimpleFIN answered HTTP ${response.status} to the claim`);
  }
  const accessUrl = response.body.trim();
  parseAccessUrl(accessUrl); // throws on anything else than an Access URL
  return accessUrl;
}

/**
 * Reads the balances of every account (no transaction).
 * @param {string} accessUrl
 * @param {Function} [request]
 */
export async function fetchAccounts(accessUrl, request = httpRequest) {
  const { base, authorization } = parseAccessUrl(accessUrl);
  const response = await request(`${base}/accounts?version=2&balances-only=1`, {
    headers: { authorization },
  });
  if (response.status === 402) {
    throw new PaymentRequiredError();
  }
  if (response.status === 401 || response.status === 403) {
    throw new AccessRevokedError();
  }
  if (response.status !== 200) {
    throw new BridgeError(`SimpleFIN answered HTTP ${response.status}`);
  }
  let json;
  try {
    json = JSON.parse(response.body);
  } catch {
    throw new BridgeError('SimpleFIN answered something else than JSON');
  }
  return parseAccountSet(json);
}

/**
 * Text from the Bridge made safe to show (protocol checklist): no control
 * character, no link (a URL could carry credentials), one line, clipped.
 */
export function sanitize(text, max = 120) {
  const clean = String(text ?? '')
    .replace(/\p{C}+/gu, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '…')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/** The stable platform id of an account: unique per connection, revealing nothing. */
export const accountKey = (connId, id) =>
  createHash('sha256').update(`${connId}\n${id}`).digest('hex').slice(0, 16);

const amount = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * The currency of an account: an ISO 4217 code, or a custom currency (a URL,
 * per the protocol: miles, points…) shown by the last part of its address.
 */
export function currencyOf(value) {
  const text = String(value ?? '').trim();
  if (/^[A-Za-z]{3}$/.test(text)) {
    return { code: text.toUpperCase(), custom: false };
  }
  let url;
  try {
    url = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? new URL(text) : null;
  } catch {
    url = null;
  }
  const label = url ? (url.pathname.split('/').filter(Boolean).pop() ?? url.hostname) : text;
  return { code: sanitize(label, 16) || '?', custom: true };
}

/**
 * The Account Set, reduced to what the integration shows.
 * @returns {{ accounts: object[], errors: object[] }}
 */
export function parseAccountSet(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.accounts)) {
    throw new BridgeError('SimpleFIN answered without an account list');
  }
  const connections = new Map(
    (Array.isArray(json.connections) ? json.connections : []).map((connection) => [
      connection?.conn_id,
      sanitize(connection?.name ?? connection?.org_name ?? '', 60),
    ]),
  );
  const accounts = [];
  const seen = new Set();
  for (const raw of json.accounts) {
    const balance = amount(raw?.balance);
    if (!raw || raw.id === undefined || balance === null) {
      continue;
    }
    const connId = String(raw.conn_id ?? raw.org?.id ?? '');
    const key = accountKey(connId, String(raw.id));
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const date = Number(raw['balance-date']);
    accounts.push({
      key,
      name: sanitize(raw.name, 60) || sanitize(raw.id, 60),
      connection: connections.get(raw.conn_id) || sanitize(raw.conn_name ?? raw.org?.name, 60),
      currency: currencyOf(raw.currency),
      balance,
      // Omitted by the Bridge when it is the balance.
      available: amount(raw['available-balance']) ?? balance,
      balanceDate: Number.isFinite(date) && date > 0 ? date * 1000 : null,
    });
  }
  // `errlist` (version 2), or the deprecated `errors` strings.
  const errors = Array.isArray(json.errlist)
    ? json.errlist
        .filter((error) => error && typeof error === 'object')
        .map((error) => ({
          code: sanitize(error.code, 40) || 'gen.',
          message: sanitize(error.msg),
          connection: connections.get(error.conn_id) ?? '',
          scope: String(error.conn_id ?? error.account_id ?? ''),
        }))
    : (Array.isArray(json.errors) ? json.errors : []).map((text) => ({
        code: 'gen.',
        message: sanitize(text),
        connection: '',
        scope: '',
      }));
  return { accounts, errors: errors.filter((error) => error.message !== '') };
}
