import test from 'node:test';
import assert from 'node:assert/strict';
import {GooglePreviewSession} from '../examples/login-google/auth-client.mjs';

const origin = 'https://preview.example.org';
const credential = 'mock.id.token';
const response = (status, body) => ({status, ok: status === 200, json: async () => body});

test('authenticates via HTTPS and keeps credential out of URLs and cookies', async () => {
  const requests = [];
  const session = new GooglePreviewSession(origin, async (url, options) => {
    requests.push({url, options});
    return response(200, url.endsWith('/auth/me') ? {authenticated: true} : {collections: []});
  });
  assert.equal(session.signedIn, false);
  await session.signIn(credential);
  assert.equal(session.signedIn, true);
  assert.deepEqual(await session.readCatalog(), {collections: []});
  assert.deepEqual(requests.map(r => r.url), [origin + '/auth/me', origin + '/catalogo']);
  for (const {url, options} of requests) {
    assert.equal(url.includes(credential), false);
    assert.equal(options.headers.Authorization, 'Bearer ' + credential);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
  }
  session.signOut();
  await assert.rejects(session.readCatalog());
  assert.equal(session.signedIn, false);
});

test('rejected identity is not stored and expiry clears session', async () => {
  const session = new GooglePreviewSession(origin, async url =>
    url.endsWith('/auth/me') ? response(200, {authenticated: true}) : response(401, {}));
  await session.signIn(credential);
  await assert.rejects(session.readCatalog(), /Entre novamente/);
  assert.equal(session.signedIn, false);
  const rejected = new GooglePreviewSession(origin, async () => response(403, {}));
  await assert.rejects(rejected.signIn(credential), /Conta não autorizada/);
  assert.equal(rejected.signedIn, false);
});

test('refuses insecure origin and cancelled login', async () => {
  for (const bad of ['http://preview.example.org', origin + '/path', 'https://user@preview.example.org']) {
    assert.throws(() => new GooglePreviewSession(bad));
  }
  let resolve;
  const session = new GooglePreviewSession(origin, () => new Promise(r => {resolve = r;}));
  const pending = session.signIn(credential);
  session.signOut();
  resolve(response(200, {authenticated: true}));
  await assert.rejects(pending, /Login não confirmado/);
  assert.equal(session.signedIn, false);
});

// Navegadores podem exigir que fetch nativo seja chamado com o receptor global.
test('native fetch keeps the global receiver and network failures have safe diagnostics', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async function () {
      assert.equal(this, globalThis);
      return response(200, {authenticated: true});
    };
    const session = new GooglePreviewSession(origin);
    await session.signIn(credential);
    assert.equal(session.signedIn, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const failed = new GooglePreviewSession(origin, async () => {
    throw new Error('private detail must not be displayed');
  });
  await assert.rejects(failed.signIn(credential), err => err.code === 'NETWORK'
      && !err.message.includes('private detail'));
  assert.equal(failed.signedIn, false);
});
