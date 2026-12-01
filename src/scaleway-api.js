// -----------------------------------------------------------------------------
// Client of Scaleway Generative APIs - Serverless (https://api.scaleway.ai/v1,
// OpenAI compatible), and of the public price list of Scaleway.
//
// Plain fetch, no SDK. Three endpoints:
//   - POST /v1/chat/completions   the assistant
//   - GET  /v1/models             the ids the key can call. Without a key it
//                                 answers 401, with a wrong key 403: it
//                                 doubles as the key check and spends nothing
//   - GET  https://api.scaleway.com/product-catalog/v2alpha1/public-catalog/products
//                                 the public product catalog, no key: price,
//                                 reasoning efforts, tasks and lifecycle of
//                                 every model (prices.js reads it)
//
// A Project ID, when given, scopes the requests and the bill to that project:
// https://api.scaleway.ai/<project id>/v1 (docs: using-generative-apis).
//
// Every call runs under a deadline. A 429 or a 5xx is retried while the
// deadline leaves room for it, honouring Retry-After; anything else fails at
// once with a ScalewayError that says what went wrong without echoing the key.
//
// What the real API answered (2026-12-01, without a key or with a made-up one):
//   - no key: 401 {"error":{"code":401,"message":"missing 'Authorization'
//     header","type":"unauthorized","param":""}};
//   - a wrong key: 403 {"error":{"code":403,"message":"insufficient permissions
//     to access the resource","type":"forbidden","param":""}} — the same 403 as
//     a key without the GenerativeApisModelAccess permission set (docs);
//   - the docs add 422 "Model Not Found" / "Missing Model", 429 "Too Many
//     Requests" / "Too Many Tokens" (per minute), and the legacy error shape
//     `{ "object": "error", "message": … }` of older models.
// Limits of every answer (docs: rate-limits): `x-ratelimit-limit-requests`,
// `x-ratelimit-remaining-requests`, `x-ratelimit-reset-requests` ("250ms"),
// the same for tokens, per minute.
// -----------------------------------------------------------------------------

export const DEFAULT_BASE_URL = 'https://api.scaleway.ai';
export const DEFAULT_CATALOG_URL =
  'https://api.scaleway.com/product-catalog/v2alpha1/public-catalog/products';

/** The error kinds, also the `kind` variable of the `error` scene trigger. */
export const ERROR_KINDS = {
  AUTH: 'auth',
  MODEL: 'model',
  RATE_LIMIT: 'rate_limit',
  TOO_LARGE: 'too_large',
  REQUEST: 'request',
  SERVER: 'server',
  UNREACHABLE: 'unreachable',
  TIMEOUT: 'timeout',
};

/** A Scaleway Project ID: a UUID. */
export const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 8000;
const MAX_ATTEMPTS = 3;
const CATALOG_PAGE_SIZE = 100;
const CATALOG_MAX_PAGES = 10;

export class ScalewayError extends Error {
  /**
   * @param {string} kind - One of ERROR_KINDS.
   * @param {string} message - What went wrong (never the key).
   * @param {object} [details] - `{ status, retryAfterMs, code }`.
   */
  constructor(kind, message, { status = null, retryAfterMs = null, code = null } = {}) {
    super(message);
    this.name = 'ScalewayError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.code = code;
  }
}

/**
 * @description The kind of a failure, from its HTTP status, the `type` of the
 * error body and its message.
 * @param {number} status - The HTTP status.
 * @param {string|null} [type] - `error.type` ("unauthorized", "forbidden"…).
 * @param {string} [message] - The message of the body.
 * @returns {string} One of ERROR_KINDS.
 */
export function kindOf(status, type = null, message = '') {
  const text = String(message ?? '');
  if (status === 401 || status === 403 || type === 'unauthorized' || type === 'forbidden') {
    return ERROR_KINDS.AUTH;
  }
  if (
    status === 404 ||
    /model not found|missing model|model .*(not found|does not exist)/i.test(text)
  ) {
    return ERROR_KINDS.MODEL;
  }
  if (status === 413) {
    return ERROR_KINDS.TOO_LARGE;
  }
  if (status === 429) {
    return ERROR_KINDS.RATE_LIMIT;
  }
  if (status === 408) {
    return ERROR_KINDS.TIMEOUT;
  }
  if (status >= 500) {
    return ERROR_KINDS.SERVER;
  }
  // 400 bad request, 422: this request only.
  return ERROR_KINDS.REQUEST;
}

/**
 * @description Hide what looks like a key.
 * @param {string} text - A text.
 * @returns {string} The text, keys masked.
 */
export function maskKeys(text) {
  return (
    String(text ?? '')
      .replace(/Bearer\s+\S+/gi, 'Bearer ***')
      // A Scaleway secret key is a UUID. A Project ID is one too, and is not
      // secret, but telling them apart in a free text is not worth the risk.
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '***')
  );
}

/**
 * @description The message of an error body, short and without secrets.
 * @param {unknown} body - The parsed body, or the raw text.
 * @returns {string} The message.
 */
export function errorMessageOf(body) {
  let message = '';
  if (typeof body === 'string') {
    message = body;
  } else if (body && typeof body === 'object') {
    // Recent models answer `{ error: { message, type, code } }`, legacy ones
    // `{ object: "error", message, type }` (docs: understanding-errors).
    const error = body.error && typeof body.error === 'object' ? body.error : body;
    const candidate = error.message ?? body.message ?? body.detail ?? body.error;
    message = typeof candidate === 'string' ? candidate : JSON.stringify(candidate ?? '');
  }
  return maskKeys(message).replace(/\s+/g, ' ').trim().slice(0, 300);
}

/**
 * @description Milliseconds asked by a Retry-After header.
 * @param {string|null} value - The header.
 * @param {number} now - Now (ms).
 * @returns {number|null} Milliseconds, null when absent or unreadable.
 */
export function parseRetryAfter(value, now = Date.now()) {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/**
 * @description A duration of the rate limit headers ("250ms", "35ms", "1s",
 * "1m30s") in milliseconds.
 * @param {string|null} value - The header.
 * @returns {number|null} Milliseconds, null when unreadable.
 */
export function parseDuration(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }
  const text = value.trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    return Math.round(Number(text) * 1000);
  }
  const units = { h: 3600_000, m: 60_000, s: 1000, ms: 1 };
  let total = 0;
  let matched = '';
  for (const part of text.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) {
    total += Number(part[1]) * units[part[2]];
    matched += part[0];
  }
  return matched === text ? Math.round(total) : null;
}

/**
 * @description The rate limit of an answer, per minute (docs: rate-limits).
 * @param {Headers} headers - The headers of the answer.
 * @param {number} now - Now (ms).
 * @returns {object|null} `{ at, limit, remaining, resetAt, tokens: { limit, remaining } }`.
 */
export function readLimits(headers, now = Date.now()) {
  const number = (name) => {
    const raw = headers?.get?.(name);
    const value = Number(raw);
    return raw !== null && raw !== undefined && raw !== '' && Number.isFinite(value) ? value : null;
  };
  const limit = number('x-ratelimit-limit-requests');
  const remaining = number('x-ratelimit-remaining-requests');
  const tokensLimit = number('x-ratelimit-limit-tokens');
  const tokensLeft = number('x-ratelimit-remaining-tokens');
  if (limit === null && remaining === null && tokensLimit === null) {
    return null;
  }
  const reset = parseDuration(headers.get('x-ratelimit-reset-requests'));
  return {
    at: now,
    limit,
    remaining,
    resetAt: reset === null ? null : now + reset,
    tokens: { limit: tokensLimit, remaining: tokensLeft },
  };
}

/**
 * @description The root of the requests: the API, scoped to a project when a
 * Project ID is given.
 * @param {string} baseUrl - The API host.
 * @param {string} [projectId] - A Project ID, or empty for the default project.
 * @returns {string} `https://api.scaleway.ai[/<project id>]/v1`.
 */
export function apiRoot(baseUrl, projectId = '') {
  const host = String(baseUrl).replace(/\/+$/, '');
  return PROJECT_ID_PATTERN.test(projectId ?? '') ? `${host}/${projectId}/v1` : `${host}/v1`;
}

/**
 * @description Build a client.
 * @param {object} options - Options.
 * @param {() => string} options.getApiKey - The current secret key.
 * @param {() => string} [options.getProjectId] - The current Project ID.
 * @param {string} [options.baseUrl] - The API host (tests point it to a fake).
 * @param {string} [options.catalogUrl] - The public product catalog.
 * @param {typeof fetch} [options.fetchImpl] - fetch.
 * @param {(ms: number) => Promise<void>} [options.sleep] - Waiting (tests skip it).
 * @param {() => number} [options.now] - Clock.
 * @returns {object} `{ chat, models, products, limits }`.
 */
export function createScalewayClient({
  getApiKey,
  getProjectId = () => '',
  baseUrl = DEFAULT_BASE_URL,
  catalogUrl = DEFAULT_CATALOG_URL,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}) {
  // The last rate limit seen, by model.
  const limits = new Map();

  /**
   * @description One HTTP call, retried on 429 / 5xx / network while the
   * deadline allows.
   * @param {string} method - GET or POST.
   * @param {string} url - The full URL.
   * @param {object} [options] - `{ body, timeoutMs, retries, auth }`.
   * @returns {Promise<object>} The parsed JSON body.
   */
  async function request(method, url, { body, timeoutMs = 30_000, retries = true, auth = true }) {
    const apiKey = auth ? getApiKey() : null;
    if (auth && !apiKey) {
      throw new ScalewayError(ERROR_KINDS.AUTH, 'No Scaleway secret key in the configuration');
    }
    const deadline = now() + timeoutMs;
    let lastError = null;
    for (let attempt = 1; attempt <= (retries ? MAX_ATTEMPTS : 1); attempt += 1) {
      const remaining = deadline - now();
      if (remaining <= 0) {
        break;
      }
      try {
        return await once(method, url, body, apiKey, remaining);
      } catch (err) {
        lastError = err;
        const retryable =
          err.kind === ERROR_KINDS.RATE_LIMIT ||
          err.kind === ERROR_KINDS.SERVER ||
          err.kind === ERROR_KINDS.UNREACHABLE;
        if (!retryable || !retries || attempt === MAX_ATTEMPTS) {
          throw err;
        }
        const wait = err.retryAfterMs ?? RETRY_BASE_MS * 2 ** (attempt - 1);
        // A long wait asked by the API, or no room left for the wait and a
        // useful answer: fail now, with the real reason, rather than later
        // with a timeout.
        if (wait > RETRY_MAX_MS || now() + wait + 1000 >= deadline) {
          throw err;
        }
        await sleep(wait);
      }
    }
    throw (
      lastError ??
      new ScalewayError(ERROR_KINDS.TIMEOUT, `No answer within ${Math.round(timeoutMs / 1000)} s`)
    );
  }

  async function once(method, url, body, apiKey, timeoutMs) {
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new ScalewayError(
          ERROR_KINDS.TIMEOUT,
          `No answer within ${Math.round(timeoutMs / 1000)} s`,
        );
      }
      throw new ScalewayError(
        ERROR_KINDS.UNREACHABLE,
        `Cannot reach Scaleway (${err?.cause?.code ?? err?.message ?? 'network error'})`,
      );
    }
    if (typeof body?.model === 'string') {
      const seen = readLimits(response.headers, now());
      if (seen) {
        limits.set(body.model, seen);
      }
    }
    const text = await response.text().catch(() => '');
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!response.ok) {
      const message = errorMessageOf(parsed ?? text) || response.statusText || 'error';
      const type =
        typeof parsed?.error?.type === 'string'
          ? parsed.error.type
          : typeof parsed?.type === 'string'
            ? parsed.type
            : null;
      throw new ScalewayError(
        kindOf(response.status, type, message),
        `HTTP ${response.status}: ${message}`,
        {
          status: response.status,
          retryAfterMs: parseRetryAfter(response.headers.get('retry-after'), now()),
          code: type,
        },
      );
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new ScalewayError(ERROR_KINDS.SERVER, 'Scaleway answered something that is not JSON', {
        status: response.status,
      });
    }
    return parsed;
  }

  const root = () => apiRoot(baseUrl, getProjectId());

  return {
    /**
     * @description POST /chat/completions.
     * @param {object} body - A chat completion request.
     * @param {object} [options] - `{ timeoutMs, retries }`.
     * @returns {Promise<object>} The completion.
     */
    chat(body, options = {}) {
      return request('POST', `${root()}/chat/completions`, { ...options, body });
    },
    /**
     * @description GET /models with the key: the ids it can call, and the
     * proof that the key is valid (a wrong key is a 403). Spends nothing.
     * @param {object} [options] - `{ timeoutMs }`.
     * @returns {Promise<Array<object>>} The models `{ id, object, created, owned_by }`.
     */
    async models(options = {}) {
      const body = await request('GET', `${root()}/models`, {
        timeoutMs: 15_000,
        retries: false,
        ...options,
      });
      return Array.isArray(body?.data) ? body.data : [];
    },
    /**
     * @description The Generative APIs products of the public catalog (no
     * key), every page.
     * @param {object} [options] - `{ timeoutMs }`.
     * @returns {Promise<Array<object>>} The products.
     */
    async products(options = {}) {
      const all = [];
      for (let page = 1; page <= CATALOG_MAX_PAGES; page += 1) {
        const url = `${catalogUrl}?product_types=generative_apis&page_size=${CATALOG_PAGE_SIZE}&page=${page}`;
        const body = await request('GET', url, {
          timeoutMs: 15_000,
          retries: false,
          auth: false,
          ...options,
        });
        const products = Array.isArray(body?.products) ? body.products : [];
        all.push(...products);
        const total = Number(body?.total_count);
        if (
          products.length < CATALOG_PAGE_SIZE ||
          (Number.isFinite(total) && all.length >= total)
        ) {
          break;
        }
      }
      return all;
    },
    /**
     * @description The last rate limit sent for a model.
     * @param {string|null} model - A model id.
     * @returns {object|null} See readLimits().
     */
    limits(model) {
      return (model && limits.get(model)) || null;
    },
  };
}
