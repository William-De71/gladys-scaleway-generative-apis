import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_MODELS,
  DEFAULT_CONFIG,
  effortFor,
  IMAGE_MODEL,
  MODELS,
  normalizeConfig,
  outputBudget,
  presetName,
  resolveModel,
  ROUTER_MODELS,
} from '../src/config.js';
import { summarizeProducts } from '../src/catalog.js';
import { PRODUCTS, PROJECT_ID } from './helpers/fake-scaleway.js';

test('defaults fill an empty or broken configuration', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
  const config = normalizeConfig({
    api_key: '  720438f9-fcb9-4ebb-80a7-808ebf15314b  ',
    project_id: 'my project',
    model: 'gpt-5',
    fast_model: 'custom',
    custom_model: 'bad id with spaces',
    reasoning: 'max',
    max_tokens: '999999',
  });
  assert.equal(config.api_key, '720438f9-fcb9-4ebb-80a7-808ebf15314b');
  assert.equal(config.project_id, '', 'a Project ID that is not a UUID is ignored');
  assert.equal(config.model, 'mistral-medium-3.5-128b', 'an unknown model falls back');
  assert.equal(config.fast_model, 'custom');
  assert.equal(config.custom_model, '', 'an id that cannot be a model id is ignored');
  assert.equal(config.reasoning, 'low');
  assert.equal(config.max_tokens, 32000);
  assert.equal(
    normalizeConfig({ project_id: ` ${PROJECT_ID.toUpperCase()} ` }).project_id,
    PROJECT_ID,
  );
  assert.equal(normalizeConfig({ max_tokens: 'x' }).max_tokens, 8192);
  assert.equal(normalizeConfig({ max_tokens: 10 }).max_tokens, 1024);
  assert.equal(Object.hasOwn(normalizeConfig({ service_tier: 'flex' }), 'service_tier'), false);
});

test('each select keeps only its values, every preset is described', () => {
  assert.equal(normalizeConfig({ model: 'glm-5.3' }).model, 'glm-5.3');
  assert.equal(normalizeConfig({ fast_model: 'qwen3.8-27b' }).fast_model, 'qwen3.8-27b');
  assert.equal(
    normalizeConfig({ fast_model: 'glm-5.3' }).fast_model,
    'mistral-small-3.2-24b-instruct-2506',
    'a slow, costly model is not offered to the router',
  );
  for (const id of [...CHAT_MODELS, ...ROUTER_MODELS]) {
    assert.ok(MODELS[id], id);
  }
  assert.equal(MODELS[IMAGE_MODEL].images, true);
  assert.ok(CHAT_MODELS.includes(IMAGE_MODEL));
  assert.ok(!CHAT_MODELS.includes('gpt-oss-120b'), 'no tool calls in Chat Completions (docs)');
});

test('the presets agree with the public catalog captured on 2026-12-01', () => {
  const live = summarizeProducts(PRODUCTS);
  for (const [id, preset] of Object.entries(MODELS)) {
    const product = live.get(id);
    if (!product) {
      continue;
    }
    assert.deepEqual(preset.efforts, product.efforts, `${id} efforts`);
    assert.equal(preset.images, product.images, `${id} images`);
    assert.equal(product.chat, true, `${id} chat`);
  }
});

test('a select set to "custom" calls the custom id, null when it is empty', () => {
  for (const id of ['llama-3.3-70b-instruct', 'qwen3-235b-a22b-instruct-2507', 'meta/x:fp8']) {
    const config = normalizeConfig({ model: 'custom', custom_model: ` ${id} ` });
    assert.equal(resolveModel(config, 'model'), id);
    assert.equal(resolveModel(config, 'fast_model'), 'mistral-small-3.2-24b-instruct-2506');
  }
  assert.equal(resolveModel(normalizeConfig({ model: 'custom' }), 'model'), null);
  assert.equal(presetName('deepseek-v4.1-flash-1017'), 'DeepSeek V4.1 Flash');
  assert.equal(presetName('x-y'), 'x-y');
});

test('the effort is the closest level the model accepts, nothing for a model that does not reason', () => {
  // Reasoning is on by default: `none` is sent to turn it off.
  assert.equal(effortFor('qwen3.6-35b-a3b', 'none'), 'none');
  assert.equal(effortFor('qwen3.6-35b-a3b', 'low'), 'none', 'a tie goes to the lower level');
  assert.equal(effortFor('qwen3.6-35b-a3b', 'high'), 'medium');
  assert.equal(effortFor('mistral-medium-3.5-128b', 'low'), 'none');
  assert.equal(effortFor('mistral-medium-3.5-128b', 'medium'), 'high');
  assert.equal(effortFor('qwen3.8-27b', 'high'), 'medium', 'medium and xhigh tie: the faster');
  assert.equal(effortFor('glm-5.3', 'medium'), 'low');
  assert.equal(effortFor('mistral-small-3.2-24b-instruct-2506', 'high'), undefined);
  assert.equal(effortFor('mistral-small-3.2-24b-instruct-2506', 'none'), undefined);
  // GPT-OSS cannot turn reasoning off (catalog efforts given at run time).
  assert.equal(effortFor('gpt-oss-120b', 'none', ['low', 'medium', 'high']), 'low');
  // The catalog wins over the preset.
  assert.equal(effortFor('qwen3.6-35b-a3b', 'high', ['none', 'low', 'medium', 'high']), 'high');
  assert.equal(effortFor('x-y', 'none', []), undefined);
  // An unknown model gets the level as asked, `none` included.
  assert.equal(effortFor('x-y', 'none'), 'none');
  assert.equal(effortFor('x-y', 'high'), 'high');
});

test('the output budget follows the configuration, the caller and the model', () => {
  assert.equal(outputBudget('qwen3.8-27b', 8192), 8192);
  assert.equal(outputBudget('qwen3.8-27b', 4096, 9000), 9000);
  assert.equal(outputBudget('qwen3.8-27b', 4096, 99999), 32000);
  assert.equal(outputBudget('mistral-medium-3.5-128b', 32000), 16384);
  assert.equal(outputBudget('x-y', 2048, 'x'), 2048);
  assert.equal(outputBudget('x-y', 16000), 16000);
});
