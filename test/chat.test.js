import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_CHAT_PURPOSES, validateAiCompletion } from '@gladysassistant/integration-sdk';
import { buildBody, createChatHandler, useOf } from '../src/chat.js';
import { normalizeConfig } from '../src/config.js';
import { createCatalog } from '../src/catalog.js';
import { createScalewayClient, ERROR_KINDS } from '../src/scaleway-api.js';
import {
  API_KEY,
  CHAT,
  completion,
  MODELS,
  PRODUCTS,
  startFakeScaleway,
} from './helpers/fake-scaleway.js';

const TOOLS = [
  {
    type: 'function',
    function: { name: 'device_set_value', parameters: { type: 'object', properties: {} } },
  },
];
const IMAGE = {
  role: 'user',
  content: [
    { type: 'text', text: 'Que vois-tu ?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } },
  ],
};

const setup = async (t, raw = {}) => {
  const api = await startFakeScaleway();
  t.after(api.close);
  const config = normalizeConfig({ api_key: API_KEY, ...raw });
  const client = createScalewayClient({
    getApiKey: () => config.api_key,
    baseUrl: api.url,
    catalogUrl: api.catalogUrl,
    sleep: async () => {},
  });
  const catalog = createCatalog({
    fetchModels: () => client.models(),
    fetchProducts: () => client.products(),
  });
  const recorded = { success: [], error: [], failures: [], successes: 0 };
  const usage = {
    recordSuccess: (entry) => recorded.success.push(entry),
    recordError: (entry) => recorded.error.push(entry),
  };
  const handler = createChatHandler({
    client,
    getConfig: () => config,
    catalog,
    usage,
    onFailure: (err, context) => recorded.failures.push({ kind: err.kind, ...context }),
    onSuccess: () => {
      recorded.successes += 1;
    },
  });
  const chats = () => api.requests.filter((request) => request.route === CHAT);
  return { api, handler, recorded, config, catalog, chats };
};

/** A catalog already filled with the captured lists. */
const filledCatalog = async () => {
  const catalog = createCatalog({
    fetchModels: async () => MODELS,
    fetchProducts: async () => PRODUCTS,
  });
  await catalog.ensure();
  return catalog;
};

test('the router gets the fast model without reasoning; the chat the main model with tools', async (t) => {
  const { handler, recorded, chats, catalog } = await setup(t);
  await catalog.ensure();
  await handler({
    messages: [
      { role: 'system', content: 'Classify' },
      { role: 'user', content: 'Allume' },
    ],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  const router = chats()[0].body;
  assert.equal(router.model, 'mistral-small-3.2-24b-instruct-2506');
  assert.equal(router.reasoning_effort, undefined, 'Mistral Small does not reason');
  assert.equal(router.tools, undefined);
  assert.equal(router.user, undefined);
  assert.equal(router.service_tier, undefined);

  const answer = await handler({
    messages: [{ role: 'user', content: 'Allume le salon' }],
    tools: TOOLS,
    tool_choice: 'required',
    max_tokens: 2000,
    purpose: AI_CHAT_PURPOSES.CHAT,
    categories: ['devices'],
  });
  const chat = chats()[1].body;
  assert.equal(chat.model, 'mistral-medium-3.5-128b');
  assert.equal(chat.reasoning_effort, 'none', 'Low gives Off: Mistral Medium has none / high');
  assert.equal(chat.include_reasoning, undefined, 'not a Scaleway parameter');
  assert.equal(chat.tool_choice, 'required');
  assert.equal(chat.max_tokens, 8192, 'the configured budget when the caller asks less');
  assert.equal(chat.max_completion_tokens, undefined);
  assert.equal(chat.purpose, undefined);
  assert.equal(chat.categories, undefined);
  assert.deepEqual(validateAiCompletion(answer), []);
  assert.equal(answer.choices[0].message.reasoning_content, undefined, 'the reasoning stays here');
  assert.deepEqual(
    recorded.success.map((entry) => entry.use),
    ['router', 'chat'],
  );
  assert.equal(recorded.success[1].usage.prompt_tokens_details.cached_tokens, 1000);
  // No cache price for Mistral Medium: 1,800 tokens at 1.50 €/M, 60 written at 7.50 €/M.
  assert.ok(Math.abs(recorded.success[1].cost - (1800 * 1.5 + 60 * 7.5) / 1e6) < 1e-12);
  assert.equal(recorded.successes, 2);
});

test('a model with a cache price counts its cached tokens at that price', async (t) => {
  const { handler, recorded, catalog } = await setup(t, { model: 'qwen3.8-27b' });
  await catalog.ensure();
  await handler({ messages: [{ role: 'user', content: 'Bonjour' }], purpose: 'chat' });
  const expected = (800 * 0.6 + 1000 * 0.12 + 60 * 3.3) / 1e6;
  assert.ok(Math.abs(recorded.success[0].cost - expected) < 1e-12);
});

test('without the price list the cost is unknown, never made up', async (t) => {
  const { api, handler, recorded } = await setup(t);
  api.reply('GET /product-catalog/v2alpha1/public-catalog/products', {
    status: 503,
    body: { message: 'down' },
  });
  await handler({ messages: [{ role: 'user', content: 'Bonjour' }], purpose: 'chat' });
  assert.equal(recorded.success[0].cost, null);
});

test('the reasoning level follows what each model accepts', async () => {
  const body = (raw, purpose = 'chat', options = {}) =>
    buildBody({ messages: [], purpose }, normalizeConfig({ api_key: 'k', ...raw }), options);
  const router = AI_CHAT_PURPOSES.INTENT_CLASSIFICATION;
  // Reasoning is on by default at Scaleway: the router turns it off.
  assert.equal(body({ fast_model: 'qwen3.6-35b-a3b' }, router).reasoning_effort, 'none');
  assert.equal(body({ fast_model: 'qwen3.8-27b' }, router).reasoning_effort, 'none');
  assert.equal(body({ reasoning: 'none' }).reasoning_effort, 'none');
  assert.equal(body({ reasoning: 'high' }).reasoning_effort, 'high');
  assert.equal(body({ model: 'glm-5.3', reasoning: 'high' }).reasoning_effort, 'high');
  assert.equal(
    body({ model: 'mistral-small-3.2-24b-instruct-2506', reasoning: 'high' }).reasoning_effort,
    undefined,
  );
  // GPT-OSS typed by hand: the catalog says it cannot turn reasoning off.
  const catalog = await filledCatalog();
  const gptOss = { model: 'custom', custom_model: 'gpt-oss-120b', reasoning: 'none' };
  assert.equal(body(gptOss, 'chat', { catalog }).reasoning_effort, 'low');
  // An unknown model gets the level as asked, `none` included.
  const custom = { model: 'custom', custom_model: 'llama-3.3-70b-instruct' };
  assert.equal(body({ ...custom, reasoning: 'none' }).reasoning_effort, 'none');
  assert.equal(body({ ...custom, reasoning: 'medium' }).reasoning_effort, 'medium');
});

test('the output budget is bounded by the model', () => {
  const config = normalizeConfig({ api_key: 'k' });
  assert.equal(
    buildBody({ messages: [], max_tokens: 30000, purpose: 'chat' }, config).max_tokens,
    16384,
    'Mistral Medium 3.5 writes at most 16k on Serverless',
  );
  assert.equal(
    buildBody(
      { messages: [], max_tokens: 30000 },
      normalizeConfig({ api_key: 'k', model: 'qwen3.8-27b' }),
    ).max_tokens,
    30000,
  );
});

test('the purposes are counted as router, digest or chat', () => {
  assert.equal(useOf(AI_CHAT_PURPOSES.INTENT_CLASSIFICATION), 'router');
  assert.equal(useOf(AI_CHAT_PURPOSES.WEEKLY_DIGEST), 'digest');
  assert.equal(useOf(AI_CHAT_PURPOSES.CHAT), 'chat');
  assert.equal(useOf(undefined), 'chat');
});

test('no tools: neither tools nor tool_choice is sent', () => {
  const body = buildBody(
    { messages: [], tools: [], tool_choice: 'auto' },
    normalizeConfig({ api_key: 'k' }),
  );
  assert.equal(body.tools, undefined);
  assert.equal(body.tool_choice, undefined);
});

test('a model that refuses reasoning_effort is asked again without it, then never', async (t) => {
  const { api, handler, chats } = await setup(t, {
    model: 'custom',
    custom_model: 'llama-3.3-70b-instruct',
  });
  api.reply(CHAT, {
    status: 400,
    body: { object: 'error', message: 'reasoning_effort is not supported for this model' },
  });
  const answer = await handler({
    messages: [{ role: 'user', content: 'Bonjour' }],
    purpose: 'chat',
  });
  assert.equal(answer.choices[0].message.content, 'Bonjour !');
  assert.equal(chats()[0].body.reasoning_effort, 'low');
  assert.equal(chats()[1].body.reasoning_effort, undefined);
  await handler({ messages: [{ role: 'user', content: 'Encore' }], purpose: 'chat' });
  assert.equal(chats()[2].body.reasoning_effort, undefined);
});

test('a tool call answer keeps its calls and loses the reasoning; another 400 goes to the core', async (t) => {
  const { api, handler, chats } = await setup(t);
  api.reply(CHAT, {
    status: 200,
    body: completion(
      {
        content: '',
        reasoning_content: 'We need to call device_set_value for the kitchen.',
        tool_calls: [
          {
            id: 'chatcmpl-tool-86e74f8150c1254f',
            type: 'function',
            function: { name: 'device_set_value', arguments: '{"room": "kitchen"}' },
          },
        ],
      },
      { finish_reason: 'tool_calls' },
    ),
  });
  const answer = await handler({
    messages: [{ role: 'user', content: 'Allume' }],
    tools: TOOLS,
    purpose: 'chat',
  });
  assert.equal(answer.choices[0].finish_reason, 'tool_calls');
  assert.equal(answer.choices[0].message.content, null);
  assert.equal(answer.choices[0].message.reasoning_content, undefined);
  assert.equal(answer.choices[0].message.tool_calls[0].id, 'chatcmpl-tool-86e74f8150c1254f');
  assert.deepEqual(validateAiCompletion(answer), []);
  api.reply(CHAT, { status: 400, body: { error: { message: 'Invalid tool definition' } } });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'Allume' }], tools: TOOLS, purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.REQUEST,
  );
  assert.equal(chats().length, 2, 'never asked again');
});

test('failures are thrown (the core names them), counted and reported', async (t) => {
  const { api, handler, recorded, chats } = await setup(t, { model: 'glm-5.3' });
  api.reply(CHAT, {
    status: 403,
    body: { error: { code: 403, message: 'insufficient permissions to access the resource' } },
  });
  await assert.rejects(
    handler({ messages: [], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.AUTH,
  );
  assert.deepEqual(recorded.failures, [{ kind: 'auth', use: 'chat', model: 'glm-5.3' }]);
  assert.equal(recorded.error[0].kind, 'auth');

  // GLM 5.3 reads no image: refused before any call.
  await assert.rejects(
    handler({ messages: [IMAGE], purpose: 'chat' }),
    /cannot read images: choose Mistral Medium 3\.5/,
  );
  assert.equal(chats().length, 1);
});

test('images go to a model that reads them', async (t) => {
  const { handler, chats } = await setup(t);
  await handler({ messages: [IMAGE], purpose: 'chat' });
  const sent = chats()[0].body.messages[0].content;
  assert.equal(sent[1].type, 'image_url');
});

test('an answer cut before any text fails clearly; a cut text is still returned', async (t) => {
  const { api, handler } = await setup(t);
  api.reply(CHAT, {
    status: 200,
    body: completion({ content: '' }, { finish_reason: 'length' }),
  });
  await assert.rejects(handler({ messages: [], purpose: 'chat' }), /cut at max_tokens/);
  api.reply(CHAT, {
    status: 200,
    body: completion({ content: 'Le début' }, { finish_reason: 'length' }),
  });
  const answer = await handler({ messages: [], purpose: 'chat' });
  assert.equal(answer.choices[0].message.content, 'Le début');
});

test('a custom model without id fails without asking for a completion', async (t) => {
  const { handler, chats } = await setup(t, { fast_model: 'custom' });
  await assert.rejects(
    handler({ messages: [], purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION }),
    (err) => err.kind === ERROR_KINDS.MODEL,
  );
  assert.equal(chats().length, 0);
});
