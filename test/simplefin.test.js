// -----------------------------------------------------------------------------
// The SimpleFIN protocol client: the token, the claim, the Access URL, the
// Account Set recorded on the public demo of the Bridge (version 2), and the
// errors of the protocol (403 on a second claim, 402, 403 on /accounts).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AccessRevokedError,
  BadTokenError,
  BridgeError,
  ClaimRefusedError,
  PaymentRequiredError,
  accountKey,
  claim,
  currencyOf,
  fetchAccounts,
  parseAccessUrl,
  parseAccountSet,
  readToken,
  sanitize,
  tokenFingerprint,
} from '../src/simplefin.js';
import { httpRequest, InsecureUrlError } from '../src/http.js';
import {
  ACCESS_URL,
  ACCOUNTS_ROUTE,
  AUTHORIZATION,
  CLAIM_URL,
  SETUP_TOKEN,
  createApi,
  fixture,
} from './helpers/world.js';

test('a setup token is the base64 of an https claim URL', () => {
  assert.deepEqual(readToken(SETUP_TOKEN), { claimUrl: CLAIM_URL });
  // Pasted with line breaks or spaces, or in the URL-safe alphabet.
  assert.deepEqual(readToken(` ${SETUP_TOKEN.slice(0, 20)}\n${SETUP_TOKEN.slice(20)} `), {
    claimUrl: CLAIM_URL,
  });
  const urlSafe = SETUP_TOKEN.replace(/\+/g, '-').replace(/\//g, '_');
  assert.deepEqual(readToken(urlSafe), { claimUrl: CLAIM_URL });
  // The token of the developer guide of the Bridge.
  assert.deepEqual(
    readToken(
      'aHR0cHM6Ly9iZXRhLWJyaWRnZS5zaW1wbGVmaW4ub3JnL3NpbXBsZWZpbi9jbGFpbS9ERU1PLXYyLTRBNzUxRTVGNjQyMzA3OUU1MDQ2',
    ),
    { claimUrl: 'https://beta-bridge.simplefin.org/simplefin/claim/DEMO-v2-4A751E5F6423079E5046' },
  );
});

test('an Access URL pasted directly is accepted; anything else is refused', () => {
  assert.deepEqual(readToken(ACCESS_URL), { accessUrl: ACCESS_URL });
  assert.equal(readToken(''), null);
  assert.equal(readToken('hello world!'), null);
  assert.equal(
    readToken(Buffer.from('http://bridge.example.com/claim/x').toString('base64')),
    null,
  );
  assert.equal(readToken('https://bridge.example.com/simplefin'), null);
  assert.equal(readToken(Buffer.from('not a url').toString('base64')), null);
});

test('the fingerprint of a token is stable and is not the token', () => {
  assert.equal(tokenFingerprint(SETUP_TOKEN), tokenFingerprint(` ${SETUP_TOKEN}\n`));
  assert.match(tokenFingerprint(SETUP_TOKEN), /^[0-9a-f]{64}$/);
  assert.ok(!tokenFingerprint(SETUP_TOKEN).includes(SETUP_TOKEN));
});

test('the Access URL gives a base without credentials and a Basic header', () => {
  assert.deepEqual(parseAccessUrl(ACCESS_URL), {
    base: 'https://bridge.example.com/simplefin',
    authorization: AUTHORIZATION,
  });
  assert.throws(() => parseAccessUrl('https://bridge.example.com/simplefin'), BadTokenError);
  assert.throws(() => parseAccessUrl('http://u:p@bridge.example.com/simplefin'), BadTokenError);
});

test('the claim POSTs once; a second claim is refused (403)', async () => {
  const api = createApi();
  assert.equal(await claim(CLAIM_URL, api.request), ACCESS_URL);
  assert.equal(api.requests[0].method, 'POST');
  await assert.rejects(claim(CLAIM_URL, api.request), ClaimRefusedError);
  api.down = 500;
  const broken = createApi();
  broken.request = async () => ({ status: 200, headers: {}, body: '<html>maintenance</html>' });
  await assert.rejects(claim(CLAIM_URL, broken.request), BadTokenError);
});

test('the accounts are read with balances only, version 2, credentials in a header', async () => {
  const api = createApi();
  await fetchAccounts(ACCESS_URL, api.request);
  const [request] = api.requests;
  assert.equal(request.route, ACCOUNTS_ROUTE);
  assert.equal(request.url, `https://bridge.example.com${ACCOUNTS_ROUTE}`);
  assert.ok(!request.url.includes('secret-0000'));
  assert.equal(request.options.headers.authorization, AUTHORIZATION);
});

test('402, 403 and other answers of /accounts', async () => {
  const api = createApi();
  api.down = 402;
  await assert.rejects(fetchAccounts(ACCESS_URL, api.request), PaymentRequiredError);
  api.down = 403;
  await assert.rejects(fetchAccounts(ACCESS_URL, api.request), AccessRevokedError);
  api.down = 502;
  await assert.rejects(fetchAccounts(ACCESS_URL, api.request), BridgeError);
  api.down = false;
  api.body = 'nope';
  await assert.rejects(fetchAccounts(ACCESS_URL, api.request), BridgeError);
  const html = async () => ({ status: 200, headers: {}, body: '<html></html>' });
  await assert.rejects(fetchAccounts(ACCESS_URL, html), BridgeError);
});

test('the demo Account Set of the Bridge', () => {
  const { accounts, errors } = parseAccountSet(fixture('simplefin/accounts-demo.json'));
  assert.deepEqual(errors, []);
  assert.deepEqual(
    accounts.map((a) => [a.name, a.connection, a.currency.code, a.balance, a.available]),
    [
      ['SimpleFIN Savings', 'SimpleFIN Demo', 'USD', 115105.51, 115105.51],
      ['SimpleFIN Checking', 'SimpleFIN Demo', 'USD', 25584.47, 25584.47],
      ['SimpleFIN Empty Account', 'SimpleFIN Demo', 'USD', 0, 0],
    ],
  );
  assert.equal(accounts[0].balanceDate, 1796342400 * 1000);
  assert.equal(accounts[0].key, accountKey('CON-SIMPLEFIN-DEMO', 'Demo Savings'));
  assert.match(accounts[0].key, /^[0-9a-f]{16}$/);
});

test('errors, a missing available balance, another and a custom currency', () => {
  const { accounts, errors } = parseAccountSet(fixture('simplefin/accounts-mixed.json'));
  assert.deepEqual(errors, [
    {
      code: 'con.auth',
      message:
        'Authentication failed for Example Credit Union. Sign in again on the SimpleFIN Bridge.',
      connection: 'Example Credit Union',
      scope: 'CON-EXAMPLE-CU',
    },
  ]);
  const card = accounts.find((a) => a.name === 'Rewards Card');
  assert.equal(card.available, -842.1);
  assert.deepEqual(accounts.find((a) => a.name === 'Toronto Savings').currency, {
    code: 'CAD',
    custom: false,
  });
  assert.deepEqual(accounts.find((a) => a.name === 'Flyer Miles').currency, {
    code: 'flight-miles',
    custom: true,
  });
});

test('version 1 errors, broken accounts and duplicates are handled', () => {
  const { accounts, errors } = parseAccountSet({
    errors: ['You must reauthenticate.'],
    accounts: [
      { id: 'a', name: 'A', currency: 'usd', balance: 'x' },
      { id: 'b', name: 'B', currency: 'usd', balance: '1.5', org: { id: 'o' } },
      { id: 'b', name: 'B again', currency: 'usd', balance: '2', org: { id: 'o' } },
      null,
    ],
  });
  assert.deepEqual(
    accounts.map((a) => [a.name, a.currency.code, a.balance, a.balanceDate]),
    [['B', 'USD', 1.5, null]],
  );
  assert.deepEqual(errors, [
    { code: 'gen.', message: 'You must reauthenticate.', connection: '', scope: '' },
  ]);
  assert.throws(() => parseAccountSet({}), BridgeError);
});

test('texts of the Bridge are sanitized before being shown', () => {
  assert.equal(sanitize('a\u0000b\nc  d'), 'a b c d');
  assert.equal(sanitize('see https://u:p@x.example/a now'), 'see … now');
  assert.equal(sanitize('x'.repeat(200), 10).length, 10);
  assert.deepEqual(currencyOf(' eur '), { code: 'EUR', custom: false });
  assert.deepEqual(currencyOf('points'), { code: 'points', custom: true });
});

test('plain http is refused before any request', async () => {
  await assert.rejects(httpRequest('http://bridge.example.com/simplefin'), InsecureUrlError);
});
