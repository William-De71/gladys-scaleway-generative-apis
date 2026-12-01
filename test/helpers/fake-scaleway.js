// -----------------------------------------------------------------------------
// A fake Scaleway on 127.0.0.1, for the tests: real HTTP, no network. It
// serves both Generative APIs (`/v1/…`, or `/<project id>/v1/…`) and the
// public product catalog (`/product-catalog/…`).
//
// Every request is recorded (`requests`); the answer of each route comes from
// a queue of handlers (`reply(route, handler)`), or a default one. A handler
// returns `{ status, body, headers }`. Captured from the real API on
// 2026-12-01: the 401 without a key, the 403 of a made-up key, and the public
// catalog (test/fixtures/products.json, a subset of its products). The shape
// of a completion and of GET /models follows the docs and the OpenAI API
// (never seen with a real key); the 429 body is the documented shape.
//
// `node --test` also runs this file: nothing starts on import.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

export const API_KEY = '720438f9-fcb9-4ebb-80a7-808ebf15314b';
export const PROJECT_ID = '78e655b5-feb0-417c-bb3f-8c448bd0e8da';

/** The rate limit headers of an answer (docs: rate-limits, per minute). */
export const LIMIT_HEADERS = {
  'x-ratelimit-limit-requests': '600',
  'x-ratelimit-remaining-requests': '599',
  'x-ratelimit-reset-requests': '250ms',
  'x-ratelimit-limit-tokens': '1000000',
  'x-ratelimit-remaining-tokens': '999976',
  'x-ratelimit-reset-tokens': '35ms',
};

/** The body without a key (captured). */
export const UNAUTHORIZED_BODY = {
  error: { code: 401, message: "missing 'Authorization' header", type: 'unauthorized', param: '' },
};

/** The body of a wrong key (captured). */
export const FORBIDDEN_BODY = {
  error: {
    code: 403,
    message: 'insufficient permissions to access the resource',
    type: 'forbidden',
    param: '',
  },
};

/** The body of a request over the limit (documented shape). */
export const RATE_LIMIT_BODY = {
  error: { code: 429, message: 'Too Many Tokens', type: 'rate_limit_exceeded', param: null },
};

/** A subset of the public product catalog, as captured on 2026-12-01. */
export const PRODUCTS = JSON.parse(
  readFileSync(new URL('../fixtures/products.json', import.meta.url), 'utf8'),
).products;

/**
 * @description A chat completion as Generative APIs returns it (OpenAI shape,
 * the reasoning in `reasoning_content`, docs: query-reasoning-models).
 * @param {object} [message] - The assistant message.
 * @param {object} [extra] - Other fields (finish_reason, usage, model).
 * @returns {object} The body.
 */
export function completion(message = { role: 'assistant', content: 'Bonjour !' }, extra = {}) {
  return {
    id: 'chatcmpl-b245166f2f4aca5f',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          reasoning_content: 'The user greets: answer briefly.',
          ...message,
        },
        finish_reason: extra.finish_reason ?? 'stop',
      },
    ],
    created: 1795599101,
    model: extra.model ?? 'mistral-medium-3.5-128b',
    object: 'chat.completion',
    usage: extra.usage ?? {
      prompt_tokens: 1800,
      completion_tokens: 60,
      total_tokens: 1860,
      prompt_tokens_details: { cached_tokens: 1000 },
    },
  };
}

/** GET /v1/models (OpenAI shape, as the Scaleway CLI reads it). */
export const MODELS = [
  'mistral-medium-3.5-128b',
  'mistral-small-3.2-24b-instruct-2506',
  'qwen3.8-27b',
  'deepseek-v4.1-flash-1017',
  'qwen3.5-397b-a17b',
  'qwen3.6-35b-a3b',
  'gemma-4-26b-a4b-it',
  'glm-5.3',
  'gpt-oss-120b',
  'llama-3.3-70b-instruct',
  'qwen3-embedding-8b',
  'whisper-large-v3',
].map((id) => ({ id, object: 'model', created: 1754992184, owned_by: 'scaleway' }));

export const CHAT = 'POST /v1/chat/completions';
export const LIST = 'GET /v1/models';
export const CATALOG = 'GET /product-catalog/v2alpha1/public-catalog/products';

/**
 * @description Start the fake Scaleway.
 * @returns {Promise<object>} `{ url, catalogUrl, requests, reply, close }`.
 */
export async function startFakeScaleway() {
  const requests = [];
  const queues = new Map();
  const defaults = {
    [CHAT]: () => ({ status: 200, body: completion(), headers: LIMIT_HEADERS }),
    [LIST]: () => ({ status: 200, body: { object: 'list', data: MODELS } }),
    [CATALOG]: (request) => {
      const query = new URLSearchParams(request.path.split('?')[1] ?? '');
      const size = Number(query.get('page_size')) || 100;
      const page = Number(query.get('page')) || 1;
      return {
        status: 200,
        body: {
          products: PRODUCTS.slice((page - 1) * size, page * size),
          total_count: PRODUCTS.length,
        },
      };
    },
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = decodeURIComponent(req.url);
      // `/<project id>/v1/…` is the same route, scoped to a project.
      const project = /^\/([0-9a-f-]{36})\/v1\//.exec(path)?.[1] ?? null;
      const bare = project ? path.slice(project.length + 1) : path;
      const route = `${req.method} ${bare.split('?')[0]}`;
      const request = {
        route,
        path,
        project,
        headers: req.headers,
        authorization: req.headers.authorization,
        body: raw ? JSON.parse(raw) : null,
      };
      requests.push(request);
      let answer;
      const queue = queues.get(route);
      if (route !== CATALOG && !request.authorization) {
        answer = { status: 401, body: UNAUTHORIZED_BODY };
      } else if (route !== CATALOG && request.authorization !== `Bearer ${API_KEY}`) {
        answer = { status: 403, body: FORBIDDEN_BODY };
      } else {
        const handler = queue?.length ? queue.shift() : defaults[route];
        answer = handler
          ? handler(request)
          : { status: 404, body: { error: { code: 404, message: 'route not found' } } };
      }
      res.writeHead(answer.status, {
        'Content-Type': 'application/json',
        ...(answer.headers ?? {}),
      });
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    catalogUrl: `http://127.0.0.1:${port}/product-catalog/v2alpha1/public-catalog/products`,
    requests,
    /**
     * @description Queue the answer of the next request of a route.
     * @param {string} route - CHAT, LIST or CATALOG.
     * @param {Function|object} handler - `(request) => answer`, or the answer.
     */
    reply(route, handler) {
      if (!queues.has(route)) {
        queues.set(route, []);
      }
      queues.get(route).push(typeof handler === 'function' ? handler : () => handler);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
