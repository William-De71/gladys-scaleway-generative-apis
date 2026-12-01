import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_TTL_MS, createCatalog, perMillion, summarizeProducts } from '../src/catalog.js';
import { MODELS, PRODUCTS } from './helpers/fake-scaleway.js';

test('the public catalog gives each chat model its prices, efforts, images and lifecycle', () => {
  const models = summarizeProducts(PRODUCTS);
  // Prices of the real catalog on 2026-12-01, euros per million tokens.
  assert.deepEqual(models.get('mistral-medium-3.5-128b'), {
    id: 'mistral-medium-3.5-128b',
    chat: true,
    images: true,
    reasoning: true,
    efforts: ['none', 'high'],
    defaultEffort: 'high',
    status: 'preview',
    price: { input: 1.5, output: 7.5, cached: null },
  });
  assert.deepEqual(models.get('qwen3.8-27b').price, { input: 0.6, output: 3.3, cached: 0.12 });
  assert.deepEqual(models.get('qwen3.6-35b-a3b').efforts, ['none', 'medium']);
  assert.equal(models.get('mistral-small-3.2-24b-instruct-2506').reasoning, false);
  assert.deepEqual(models.get('mistral-small-3.2-24b-instruct-2506').efforts, []);
  assert.equal(models.get('glm-5.3').images, false);
  assert.equal(models.get('glm-5.2').status, 'end_of_life');
  assert.equal(models.get('qwen3-embedding-8b').chat, false, 'an embedding model cannot chat');
  // The batch offer (half price) never replaces the real-time one.
  assert.equal(models.get('gpt-oss-120b').price.input, 0.15);
});

test('prices and odd products are read safely', () => {
  assert.equal(
    perMillion({
      price: { retail_price: { currency_code: 'EUR', units: 0, nanos: 1_500_000 } },
      unit_of_measure: { unit: 'token', size: 1000 },
    }),
    1.5,
  );
  assert.equal(perMillion({ unit_of_measure: { unit: 'token', size: 1000 } }), null);
  assert.equal(
    perMillion({
      price: { retail_price: { units: 0, nanos: 3_000_000 } },
      unit_of_measure: { unit: 'minute', size: 1 },
    }),
    null,
    'an audio minute is not a token price',
  );
  const odd = summarizeProducts([
    null,
    { product: 'x' },
    {
      product: 'y',
      locality: { region: 'nl-ams' },
      properties: { generative_apis: { consumption_mode: 'realtime', tasks: ['chat'] } },
    },
    {
      product: 'z',
      properties: {
        generative_apis: {
          consumption_mode: 'realtime',
          tasks: ['chat'],
          supported_apis: ['/v1/chat/completions'],
        },
      },
    },
  ]);
  assert.deepEqual([...odd.keys()], ['z'], 'another region or no properties: skipped');
  assert.equal(odd.get('z').price, null, 'no price given: unknown, never zero');
  assert.equal(summarizeProducts(undefined).size, 0);
});

test('the lists are read once, again after 12 hours, and kept on failure', async () => {
  let now = 1_000_000;
  let calls = 0;
  let fail = false;
  const errors = [];
  const catalog = createCatalog({
    fetchModels: async () => {
      calls += 1;
      if (fail) {
        throw new Error('down');
      }
      return MODELS;
    },
    fetchProducts: async () => {
      if (fail) {
        throw new Error('prices down');
      }
      return PRODUCTS;
    },
    now: () => now,
    onError: (err, what) => errors.push(`${what}: ${err.message}`),
  });
  assert.equal(catalog.loaded(), false);
  assert.equal(catalog.name('qwen3.8-27b'), 'Qwen 3.8 27B');
  assert.equal(catalog.price('qwen3.8-27b'), null, 'no price before the list');
  await catalog.ensure();
  await catalog.ensure();
  assert.equal(calls, 1);
  assert.equal(catalog.priced(), true);
  assert.deepEqual(catalog.price('glm-5.3'), { input: 1.8, output: 5.5, cached: null });
  assert.equal(catalog.lookup('qwen3.8-27b').listed, true);
  assert.equal(catalog.lookup('qwen3.5-397b-a17b').chat, null, 'listed, not in the price subset');
  assert.equal(catalog.lookup('glm-5.2').listed, false, 'priced, no longer served');
  assert.equal(catalog.lookup('nope'), undefined);
  assert.equal(catalog.lookup(null), undefined);
  now += CATALOG_TTL_MS + 1;
  fail = true;
  await catalog.ensure();
  assert.equal(calls, 2);
  assert.deepEqual(errors.sort(), ['models: down', 'prices: prices down']);
  assert.ok(catalog.lookup('glm-5.3'), 'the old lists stay');
  assert.ok(catalog.price('glm-5.3'));
  await catalog.ensure();
  assert.equal(calls, 2, 'no new try within 10 minutes of a failure');
  assert.equal(catalog.name(null), '–');
  assert.equal(catalog.name('llama-3.3-70b-instruct'), 'llama-3.3-70b-instruct');
});

test('a list read by the key check is kept; an empty one is ignored', () => {
  const catalog = createCatalog({ fetchModels: async () => [], fetchProducts: async () => [] });
  catalog.accept([]);
  assert.equal(catalog.loaded(), false);
  catalog.accept(MODELS);
  assert.equal(catalog.loaded(), true);
});
