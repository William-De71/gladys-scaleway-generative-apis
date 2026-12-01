// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`) and a fake Scaleway
// (test/helpers/fake-scaleway.js), a real HTTP server on 127.0.0.1. No test
// touches the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import {
  AI_CHAT_PURPOSES,
  validateAiCompletion,
  validateWidgetContent,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS, createApp } from '../src/app.js';
import { TRIGGERS } from '../src/events.js';
import { WIDGETS } from '../src/widgets.js';
import {
  API_KEY,
  CATALOG,
  CHAT,
  LIST,
  PROJECT_ID,
  RATE_LIMIT_BODY,
  startFakeScaleway,
} from './helpers/fake-scaleway.js';

const LIMITED = { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '60' } };

const start = async (t, config = { api_key: API_KEY }) => {
  const api = await startFakeScaleway();
  const dir = await mkdtemp(join(tmpdir(), 'scaleway-app-'));
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    baseUrl: api.url,
    catalogUrl: api.catalogUrl,
    sleep: async () => {},
    usageFile: join(dir, 'usage.json'),
    timeZone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.whenReady();
  t.after(async () => {
    app.usage.stop();
    await gladys.disconnect?.();
    await api.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { api, gladys, app };
};

test('connects: checks the key, the models and the prices without spending a token, status OK', async (t) => {
  const { api, gladys } = await start(t);
  assert.deepEqual(api.requests.map((r) => r.route).sort(), [CATALOG, LIST]);
  assert.equal(api.requests.find((r) => r.route === CATALOG).authorization, undefined);
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('a Project ID sends every request of the key to that project', async (t) => {
  const { api, gladys } = await start(t, { api_key: API_KEY, project_id: PROJECT_ID });
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  const scoped = api.requests.filter((r) => r.route !== CATALOG);
  assert.equal(scoped.length, 2);
  assert.ok(scoped.every((r) => r.project === PROJECT_ID));
});

test('without a key: status explains it, nothing is called', async (t) => {
  const { api, gladys } = await start(t, {});
  assert.equal(api.requests.length, 0);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Security and Identity, API keys/);
});

test('answers the AI requests of the core with valid completions', async (t) => {
  const { api, gladys } = await start(t);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'Bonjour' }],
    tools: [
      { type: 'function', function: { name: 'x', parameters: { type: 'object', properties: {} } } },
    ],
    tool_choice: 'auto',
    purpose: AI_CHAT_PURPOSES.CHAT,
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  assert.deepEqual(validateAiCompletion(ack.data), []);
  assert.equal(ack.data.choices[0].message.content, 'Bonjour !');
  const body = api.requests.at(-1).body;
  assert.equal(body.tool_choice, 'auto');
  assert.equal(body.reasoning_effort, 'none', 'Low gives Off for Mistral Medium 3.5');
});

test('a rate limit: the ack fails, one error event, status explains, then recovery', async (t) => {
  const { api, gladys } = await start(t);
  for (let i = 0; i < 3; i += 1) {
    api.reply(CHAT, LIMITED);
  }
  for (let i = 0; i < 3; i += 1) {
    const ack = await gladys.fake.aiChat({
      messages: [{ role: 'user', content: 'x' }],
      purpose: 'chat',
    });
    assert.equal(ack.success, false);
  }
  assert.equal(
    api.requests.filter((r) => r.route === CHAT).length,
    3,
    'a wait of a minute is never retried',
  );
  await tick();
  const errors = gladys.fake.sceneEvents.filter(
    (event) => (event.key ?? event.event_key) === TRIGGERS.ERROR,
  );
  assert.equal(errors.length, 1, JSON.stringify(gladys.fake.sceneEvents));
  assert.equal(JSON.stringify(errors[0]).includes('rate_limit'), true);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Limite de Generative APIs atteinte/);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: 'chat',
  });
  assert.equal(ack.success, true);
  await tick();
  assert.ok(
    gladys.fake.sceneEvents.some((event) => (event.key ?? event.event_key) === TRIGGERS.RECOVERED),
  );
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('the test button answers with each model, its time and the requests left this minute', async (t) => {
  const { gladys, api } = await start(t, { api_key: API_KEY, fast_model: 'qwen3.6-35b-a3b' });
  const ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.equal(ack.success, true);
  const text = ack.data.message.fr;
  assert.match(
    text,
    /Discussion — Mistral Medium 3\.5 a répondu en .* Il reste 599 requêtes sur 600 pour cette minute/,
  );
  assert.match(text, /Routeur — Qwen 3\.6 35B a répondu en/);
  const tests = api.requests.filter((r) => r.route === CHAT).map((r) => r.body);
  assert.deepEqual(
    tests.map((body) => [body.model, body.reasoning_effort, body.max_tokens]),
    [
      ['mistral-medium-3.5-128b', 'none', 1024],
      ['qwen3.6-35b-a3b', 'none', 1024],
    ],
  );
});

test('the widget counts what was asked, with the estimated cost, valid in every language', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  for (const language of ['en', 'fr', 'de', 'es']) {
    const ack = await gladys.fake.widgetGet(WIDGETS.USAGE, { language });
    assert.equal(ack.success, true);
    assert.deepEqual(validateWidgetContent(ack.data.content), [], language);
    const tiles = ack.data.content.components.filter((c) => c.type === 'value');
    assert.equal(tiles[0].value, 2);
    assert.equal(tiles.length, 5);
    // Two answers of 800 + 1,000 cached + 60 tokens, priced from the catalog
    // read at startup: well under a cent.
    assert.match(tiles[2].value, /^< /);
  }
});

test('an embedding model typed by hand is refused at once', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'qwen3-embedding-8b',
  });
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /n’est pas un modèle de discussion/);
});

test('a model past its end of life only warns: Scaleway routes it to a successor', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.configUpdated({ api_key: API_KEY, model: 'custom', custom_model: 'glm-5.2' });
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
  const ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.match(ack.data.message.fr, /glm-5\.2 est en fin de vie chez Scaleway/);
});

test('a new configuration is applied and checked at once', async (t) => {
  const { gladys, app } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'Llama-9-Unknown',
  });
  assert.equal(app.getConfig().model, 'custom');
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Llama-9-Unknown/);
});

test('a key refused at startup shows on the status', async (t) => {
  const { gladys } = await start(t, { api_key: '00000000-0000-0000-0000-000000000000' });
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Scaleway a refusé la clé secrète/);
  assert.doesNotMatch(JSON.stringify(status), /00000000-0000/);
});
