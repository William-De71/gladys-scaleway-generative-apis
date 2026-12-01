// -----------------------------------------------------------------------------
// What is known about the models, from two sources read every 12 hours:
//
//   - GET /v1/models with the key: the ids this key can call (`id`, `object`,
//     `created`, `owned_by`: no name, no capability, no price);
//   - the public product catalog of Scaleway (no key): one product per model,
//     token type and consumption mode, with the price in euros before tax and
//     `properties.generative_apis` — `tasks` (chat, code, vision, embeddings,
//     ocr, audio_transcription), `supported_apis`, `reasoning`,
//     `supported_reasoning_values`, `default_reasoning_value` — and a
//     lifecycle `status` (preview, general_availability, end_of_life, retired).
//
// The lists tell the administrator at once that a model id is wrong, retired
// or not a chat model, give the reasoning efforts a model really accepts (the
// docs page and the catalog disagree for Qwen 3.5 / 3.6: the catalog wins) and
// price the requests. A failure keeps the last lists: they help, they are
// never needed to answer. Names come from config.js.
// -----------------------------------------------------------------------------

import { presetName } from './config.js';

export const CATALOG_TTL_MS = 12 * 3600_000;
const RETRY_AFTER_FAILURE_MS = 10 * 60_000;

/** The region of Generative APIs - Serverless (api.scaleway.ai). */
export const REGION = 'fr-par';

/** Lifecycle states after which a model should not be used any more. */
export const ENDING = new Set(['end_of_life', 'retired']);

/**
 * @description The price of a product in euros per million tokens.
 * @param {object} product - A product of the public catalog.
 * @returns {number|null} Euros per million tokens, null when absent.
 */
export function perMillion(product) {
  const retail = product?.price?.retail_price;
  const size = Number(product?.unit_of_measure?.size) || 1;
  if (!retail || product?.unit_of_measure?.unit !== 'token') {
    return null;
  }
  const euros = (Number(retail.units) || 0) + (Number(retail.nanos) || 0) / 1e9;
  return Math.round(((euros * 1e6) / size) * 1e6) / 1e6;
}

/**
 * @description Group the products of the public catalog by model: what the
 * real-time (not batch) offer of the Paris region says about each one.
 * @param {Array<object>} products - The products.
 * @returns {Map<string, object>} id -> `{ id, chat, images, reasoning,
 * efforts, defaultEffort, status, price }`, `price` in euros per million
 * tokens `{ input, output, cached }` (null when unknown).
 */
export function summarizeProducts(products) {
  const models = new Map();
  for (const product of Array.isArray(products) ? products : []) {
    const info = product?.properties?.generative_apis;
    const id = typeof product?.product === 'string' ? product.product : null;
    if (!info || !id || info.consumption_mode !== 'realtime') {
      continue;
    }
    if (product.locality?.region && product.locality.region !== REGION) {
      continue;
    }
    const tasks = Array.isArray(info.tasks) ? info.tasks : [];
    const apis = Array.isArray(info.supported_apis) ? info.supported_apis : [];
    const entry = models.get(id) ?? {
      id,
      chat: tasks.includes('chat') && apis.includes('/v1/chat/completions'),
      images: tasks.includes('vision'),
      reasoning: info.reasoning === true,
      efforts: Array.isArray(info.supported_reasoning_values)
        ? info.supported_reasoning_values.filter((value) => typeof value === 'string')
        : [],
      defaultEffort:
        typeof info.default_reasoning_value === 'string' ? info.default_reasoning_value : null,
      status: typeof product.status === 'string' ? product.status : null,
      price: { input: null, output: null, cached: null },
    };
    const price = perMillion(product);
    if (info.token_type === 'input_token') {
      entry.price.input = price;
    } else if (info.token_type === 'output_token') {
      entry.price.output = price;
    } else if (info.token_type === 'input_cached_token') {
      entry.price.cached = price;
    }
    models.set(id, entry);
  }
  for (const entry of models.values()) {
    if (entry.price.input === null && entry.price.output === null) {
      entry.price = null;
    } else {
      entry.price = {
        input: entry.price.input ?? 0,
        output: entry.price.output ?? 0,
        // No separate cache price: the cached tokens are counted at the input
        // price, so the estimate never comes out lower than the bill.
        cached: entry.price.cached,
      };
    }
  }
  return models;
}

/**
 * @description Build the catalog cache.
 * @param {object} options - Options.
 * @param {() => Promise<Array<object>>} options.fetchModels - `client.models`.
 * @param {() => Promise<Array<object>>} options.fetchProducts - `client.products`.
 * @param {() => number} [options.now] - Clock.
 * @param {(err: Error, what: string) => void} [options.onError] - Failures (logged).
 * @returns {object} `{ refresh, ensure, accept, lookup, info, price, name, loaded }`.
 */
export function createCatalog({ fetchModels, fetchProducts, now = Date.now, onError = () => {} }) {
  let ids = new Set();
  let products = new Map();
  let loadedAt = 0;
  let failedAt = 0;
  let pending = null;

  /**
   * @description Keep a list of GET /models read elsewhere (the key check
   * reads it too).
   * @param {Array<object>} models - The entries of GET /models.
   */
  function accept(models) {
    if (Array.isArray(models) && models.length > 0) {
      ids = new Set(models.map((model) => String(model?.id ?? '')).filter(Boolean));
      loadedAt = now();
    }
  }

  async function readProducts() {
    try {
      const summary = summarizeProducts(await fetchProducts());
      if (summary.size > 0) {
        products = summary;
      }
    } catch (err) {
      onError(err, 'prices');
    }
  }

  async function refresh() {
    if (pending) {
      return pending;
    }
    pending = (async () => {
      const [models] = await Promise.allSettled([fetchModels(), readProducts()]);
      if (models.status === 'fulfilled') {
        accept(models.value);
      } else {
        failedAt = now();
        onError(models.reason, 'models');
      }
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  return {
    refresh,
    accept,
    readProducts,

    /**
     * @description The lists, read again when older than 12 hours (and not
     * after a failure of less than 10 minutes).
     * @returns {Promise<void>} When they are as fresh as they can be.
     */
    async ensure() {
      const stale = ids.size === 0 || products.size === 0 || now() - loadedAt > CATALOG_TTL_MS;
      const cooling = failedAt > 0 && now() - failedAt < RETRY_AFTER_FAILURE_MS;
      if (stale && !cooling) {
        await refresh();
      }
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {object|undefined} What is known: `{ id, listed, chat, images,
     * efforts, defaultEffort, status, price }`; undefined when neither list
     * knows it.
     */
    lookup(id) {
      if (!id) {
        return undefined;
      }
      const product = products.get(id);
      const listed = ids.has(id);
      if (!product && !listed) {
        return undefined;
      }
      return { id, listed, ...(product ?? { chat: null, images: null, efforts: null }) };
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {object|undefined} The summary of the public catalog.
     */
    info(id) {
      return id ? products.get(id) : undefined;
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {object|null} Its prices in euros per million tokens.
     */
    price(id) {
      return (id && products.get(id)?.price) || null;
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {string} Its display name ("Mistral Medium 3.5"), or the id.
     */
    name(id) {
      return id ? presetName(id) : '–';
    },

    /** @returns {boolean} Whether the ids of GET /models were read. */
    loaded() {
      return ids.size > 0;
    },

    /** @returns {boolean} Whether the public catalog was read. */
    priced() {
      return products.size > 0;
    },
  };
}
