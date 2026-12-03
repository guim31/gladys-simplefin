// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTPS request on node:https.
// SimpleFIN requires TLS everywhere, with verified certificates (protocol
// checklist): a plain http:// URL is refused before any byte leaves, and the
// certificate check is never turned off.
//
// The client takes this function as a parameter: the tests replace it with an
// in-memory SimpleFIN Bridge (test/helpers/world.js).
// -----------------------------------------------------------------------------

import https from 'node:https';

// A few accounts weigh a few KB with balances only; transactions are never asked.
const MAX_BODY_BYTES = 4 * 1024 * 1024;

export class InsecureUrlError extends Error {
  constructor() {
    super('SimpleFIN URLs must use HTTPS');
    this.name = 'InsecureUrlError';
  }
}

/**
 * @param {string} url absolute https:// URL, without credentials
 * @param {object} [options]
 * @param {string} [options.method] GET or POST (an empty POST claims a setup token)
 * @param {Record<string, string>} [options.headers]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string }>}
 */
export function httpRequest(url, { method = 'GET', headers = {}, timeoutMs = 60_000 } = {}) {
  const target = new URL(url);
  if (target.protocol !== 'https:') {
    return Promise.reject(new InsecureUrlError());
  }
  const requestHeaders = {
    accept: 'application/json, text/plain',
    'user-agent': 'gladys-simplefin',
    ...(method === 'POST' ? { 'content-length': 0 } : {}),
    ...headers,
  };

  return new Promise((resolve, reject) => {
    const request = https.request(
      target,
      { method, headers: requestHeaders, timeout: timeoutMs },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            request.destroy(new Error('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        response.on('error', reject);
      },
    );
    // `timeout` is socket inactivity only: a server trickling bytes would hold
    // a cycle forever without this overall deadline. The Bridge may take
    // several seconds when it refreshes a bank on the fly.
    const deadline = setTimeout(() => {
      const error = new Error(`Timed out after ${timeoutMs} ms`);
      error.code = 'ETIMEDOUT';
      request.destroy(error);
    }, timeoutMs);
    deadline.unref?.();
    request.on('close', () => clearTimeout(deadline));
    request.on('timeout', () => {
      const error = new Error(`Timed out after ${timeoutMs} ms`);
      error.code = 'ETIMEDOUT';
      request.destroy(error);
    });
    request.on('error', reject);
    request.end();
  });
}
