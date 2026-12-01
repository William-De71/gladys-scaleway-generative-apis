import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  apiRoot,
  createScalewayClient,
  ERROR_KINDS,
  errorMessageOf,
  kindOf,
  maskKeys,
  parseDuration,
  parseRetryAfter,
  readLimits,
  ScalewayError,
} from '../src/scaleway-api.js';
import {
  API_KEY,
  CATALOG,
  CHAT,
  LIST,
  MODELS,
  PRODUCTS,
  PROJECT_ID,
  RATE_LIMIT_BODY,
  startFakeScaleway,
} from './helpers/fake-scaleway.js';

const client = (api, options = {}) => {
  const waits = [];
  const instance = createScalewayClient({
    getApiKey: () => options.key ?? API_KEY,
    baseUrl: api.url,
    catalogUrl: api.catalogUrl,
    sleep: async (ms) => {
      waits.push(ms);
    },
    now: () => 1_000_000,
    ...options,
  });
  return { instance, waits };
};

test('sends the key as a Bearer token, returns the JSON body and keeps the rate limit per model', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance } = client(api);
  const body = await instance.chat({
    model: 'mistral-small-3.2-24b-instruct-2506',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(body.choices[0].message.content, 'Bonjour !');
  const sent = api.requests[0];
  assert.equal(sent.authorization, `Bearer ${API_KEY}`);
  assert.equal(sent.path, '/v1/chat/completions');
  assert.equal(sent.body.model, 'mistral-small-3.2-24b-instruct-2506');
  assert.deepEqual(instance.limits('mistral-small-3.2-24b-instruct-2506'), {
    at: 1_000_000,
    limit: 600,
    remaining: 599,
    resetAt: 1_000_000 + 250,
    tokens: { limit: 1_000_000, remaining: 999_976 },
  });
  assert.equal(instance.limits('glm-5.3'), null);
  assert.deepEqual(await instance.models(), MODELS);
  assert.deepEqual(
    api.requests.map((request) => request.route),
    [CHAT, LIST],
  );
});

test('a Project ID scopes every request to that project', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance } = client(api, { getProjectId: () => PROJECT_ID });
  await instance.chat({ model: 'glm-5.3', messages: [] });
  await instance.models();
  assert.deepEqual(
    api.requests.map((request) => [request.path, request.project]),
    [
      [`/${PROJECT_ID}/v1/chat/completions`, PROJECT_ID],
      [`/${PROJECT_ID}/v1/models`, PROJECT_ID],
    ],
  );
  assert.equal(
    apiRoot('https://api.scaleway.ai/', PROJECT_ID),
    `https://api.scaleway.ai/${PROJECT_ID}/v1`,
  );
  assert.equal(apiRoot('https://api.scaleway.ai', 'not-a-uuid'), 'https://api.scaleway.ai/v1');
  assert.equal(apiRoot('https://api.scaleway.ai', ''), 'https://api.scaleway.ai/v1');
});

test('the public catalog is read without a key, every page', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance } = client(api, { key: '' });
  const products = await instance.products();
  assert.equal(products.length, PRODUCTS.length);
  assert.ok(api.requests.every((request) => request.route === CATALOG && !request.authorization));
  assert.match(api.requests[0].path, /product_types=generative_apis&page_size=100&page=1$/);
  // Two pages when the first is full.
  const many = Array.from({ length: 150 }, (_, index) => ({ ...PRODUCTS[0], sku: `s${index}` }));
  api.reply(CATALOG, { status: 200, body: { products: many.slice(0, 100), total_count: 150 } });
  api.reply(CATALOG, { status: 200, body: { products: many.slice(100), total_count: 150 } });
  assert.equal((await instance.products()).length, 150);
  assert.match(api.requests.at(-1).path, /page=2$/);
});

test('no key: fails before any request', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance } = client(api, { key: '' });
  await assert.rejects(
    instance.chat({}),
    (err) => err instanceof ScalewayError && err.kind === ERROR_KINDS.AUTH,
  );
  assert.equal(api.requests.length, 0);
});

test('HTTP failures become error kinds, the key never in the message', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const wrong = '00000000-0000-0000-0000-000000000000';
  const { instance } = client(api, { key: wrong });
  // The real answer to a wrong key is a 403, also on GET /models.
  await assert.rejects(
    instance.chat({}),
    (err) =>
      err.kind === ERROR_KINDS.AUTH &&
      err.status === 403 &&
      err.code === 'forbidden' &&
      err.message === 'HTTP 403: insufficient permissions to access the resource' &&
      !err.message.includes(wrong),
  );
  await assert.rejects(instance.models(), (err) => err.kind === ERROR_KINDS.AUTH);
  const good = client(api).instance;
  api.reply(CHAT, { status: 422, body: { error: { code: 422, message: 'Model Not Found' } } });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.MODEL);
  api.reply(CHAT, { status: 404, body: { error: { message: 'route not found' } } });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.MODEL);
  api.reply(CHAT, { status: 413, body: { error: { message: 'Request Entity Too Large' } } });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.TOO_LARGE);
  assert.equal(api.requests.length, 5, 'a request too large is never retried');
  // The legacy error shape of older models.
  api.reply(CHAT, {
    status: 400,
    body: { object: 'error', message: 'reasoning_effort is not supported', type: 'BadRequest' },
  });
  await assert.rejects(
    good.chat({}),
    (err) => err.kind === ERROR_KINDS.REQUEST && /reasoning_effort/.test(err.message),
  );
  api.reply(CHAT, { status: 200, body: 'not json' });
  // Not JSON: a server fault, retried like a 5xx (here without retry).
  await assert.rejects(good.chat({}, { retries: false }), (err) => err.kind === ERROR_KINDS.SERVER);
});

test('429 and 5xx are retried with Retry-After or backoff, then give up', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance, waits } = client(api, { now: Date.now });
  api.reply(CHAT, { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '2' } });
  api.reply(CHAT, { status: 502, body: { error: { message: 'Bad Gateway' } } });
  const body = await instance.chat({});
  assert.equal(body.choices[0].message.content, 'Bonjour !');
  assert.deepEqual(waits, [2000, 2000]);
  for (let i = 0; i < 3; i += 1) {
    api.reply(CHAT, { status: 503, body: { error: { message: 'busy' } } });
  }
  await assert.rejects(instance.chat({}), (err) => err.kind === ERROR_KINDS.SERVER);
  assert.equal(api.requests.length, 6);
  // The key check never retries.
  api.reply(LIST, { status: 503, body: { error: { message: 'busy' } } });
  await assert.rejects(instance.models(), (err) => err.kind === ERROR_KINDS.SERVER);
  assert.equal(api.requests.length, 7);
});

test('a wait that would not fit in the deadline fails at once with the real reason', async (t) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const { instance, waits } = client(api, { now: Date.now });
  api.reply(CHAT, { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '60' } });
  await assert.rejects(
    instance.chat({}, { timeoutMs: 18_000 }),
    (err) => err.kind === ERROR_KINDS.RATE_LIMIT && /Too Many Tokens/.test(err.message),
  );
  assert.deepEqual(waits, []);
});

test('an unreachable API and a timeout are named as such', async () => {
  const unreachable = createScalewayClient({
    getApiKey: () => 'k',
    baseUrl: 'http://127.0.0.1:9',
    sleep: async () => {},
  });
  await assert.rejects(
    unreachable.chat({}, { retries: false }),
    (err) => err.kind === ERROR_KINDS.UNREACHABLE,
  );
  const slow = createScalewayClient({
    getApiKey: () => 'k',
    fetchImpl: (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      ),
  });
  // AbortSignal.timeout does not keep the process alive: this timer does.
  const hold = setTimeout(() => {}, 1000);
  await assert.rejects(
    slow.chat({}, { timeoutMs: 50, retries: false }),
    (err) => err.kind === ERROR_KINDS.TIMEOUT,
  );
  clearTimeout(hold);
});

test('kinds, error bodies, keys, limits, durations and Retry-After are read safely', () => {
  assert.equal(kindOf(401), 'auth');
  assert.equal(kindOf(403, 'forbidden', 'insufficient permissions to access the resource'), 'auth');
  assert.equal(kindOf(400, 'unauthorized'), 'auth');
  assert.equal(kindOf(404), 'model');
  assert.equal(kindOf(422, null, 'Model Not Found'), 'model');
  assert.equal(kindOf(422, null, 'Missing Model'), 'model');
  assert.equal(kindOf(400, null, 'The model `nope` does not exist.'), 'model');
  assert.equal(kindOf(408), 'timeout');
  assert.equal(kindOf(413), 'too_large');
  assert.equal(kindOf(429), 'rate_limit');
  assert.equal(kindOf(502), 'server');
  assert.equal(kindOf(400), 'request');
  assert.equal(kindOf(422), 'request');
  assert.equal(maskKeys(`key ${API_KEY} refused`), 'key *** refused');
  assert.equal(
    errorMessageOf({ error: { message: 'Bearer abc.def is invalid' } }),
    'Bearer *** is invalid',
  );
  assert.equal(errorMessageOf({ object: 'error', message: 'legacy' }), 'legacy');
  assert.equal(errorMessageOf({ detail: 'Not Found' }), 'Not Found');
  assert.equal(errorMessageOf('x'.repeat(500)).length, 300);
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter(new Date(10_000).toUTCString(), 4000), 6000);
  assert.equal(parseRetryAfter('soon'), null);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseDuration('250ms'), 250);
  assert.equal(parseDuration('1m30s'), 90_000);
  assert.equal(parseDuration('2'), 2000);
  assert.equal(parseDuration('soon'), null);
  assert.equal(readLimits(new Headers({}), 0), null);
  assert.deepEqual(readLimits(new Headers({ 'x-ratelimit-remaining-requests': '0' }), 5), {
    at: 5,
    limit: null,
    remaining: 0,
    resetAt: null,
    tokens: { limit: null, remaining: null },
  });
});
