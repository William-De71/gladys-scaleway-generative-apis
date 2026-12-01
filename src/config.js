// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the administrator in Gladys from the `config_schema` of the
// manifest; the SDK fetches it (`gladys.getConfig()`) and notifies every
// change (`gladys.onConfigUpdated()`). This module provides the defaults and
// normalizes what arrives, so the rest of the code never deals with
// `undefined`, a number typed as a string, or a model the select no longer
// offers.
// -----------------------------------------------------------------------------

/**
 * The models offered in the Configuration screen, with what is known about
 * them on Generative APIs - Serverless (docs: supported-models, validated
 * 2026-08-14; public product catalog read on 2026-12-01). The ids are those of
 * the Serverless offer: Scaleway deprecates a model with at least a month of
 * notice, then routes its requests to a model of similar price after its end
 * of life (docs: model-lifecycle); "Other model" covers the rest.
 *
 *   - `efforts`  the `reasoning_effort` values the model accepts, from the
 *                least to the most (public catalog,
 *                `supported_reasoning_values`, read again at run time); empty:
 *                the model does not reason and gets none;
 *   - `images`   it reads the images of the chat (catalog task `vision`);
 *   - `maxOutput` the largest answer of the Serverless offer (docs).
 *
 * Left out on purpose: GPT-OSS 120B (docs: "the Chat Completions API does not
 * yet support tool-calling for this model"), Llama 3.3 and Gemma 3 (legacy,
 * limited tool calls), the models past their end of life.
 */
export const MODELS = {
  'mistral-medium-3.5-128b': {
    name: 'Mistral Medium 3.5',
    efforts: ['none', 'high'],
    images: true,
    maxOutput: 16_384,
  },
  'qwen3.8-27b': {
    name: 'Qwen 3.8 27B',
    efforts: ['none', 'low', 'medium', 'xhigh'],
    images: true,
    maxOutput: 32_768,
  },
  'deepseek-v4.1-flash-1017': {
    name: 'DeepSeek V4.1 Flash',
    efforts: ['none', 'low', 'high', 'max'],
    images: true,
    maxOutput: 32_768,
  },
  'qwen3.5-397b-a17b': {
    name: 'Qwen 3.5 397B',
    efforts: ['none', 'medium'],
    images: true,
    maxOutput: 16_384,
  },
  'glm-5.3': {
    name: 'GLM 5.3',
    efforts: ['none', 'low', 'high', 'max'],
    images: false,
    maxOutput: 24_576,
  },
  'qwen3.6-35b-a3b': {
    name: 'Qwen 3.6 35B',
    efforts: ['none', 'medium'],
    images: true,
    maxOutput: 32_768,
  },
  'gemma-4-26b-a4b-it': {
    name: 'Gemma 4 26B',
    efforts: ['none', 'medium'],
    images: true,
    maxOutput: 32_768,
  },
  'mistral-small-3.2-24b-instruct-2506': {
    name: 'Mistral Small 3.2',
    efforts: [],
    images: true,
    maxOutput: 32_768,
  },
};

/** The values of each select, in the order of the manifest. */
export const CHAT_MODELS = [
  'mistral-medium-3.5-128b',
  'qwen3.8-27b',
  'deepseek-v4.1-flash-1017',
  'qwen3.5-397b-a17b',
  'glm-5.3',
  'qwen3.6-35b-a3b',
  'gemma-4-26b-a4b-it',
  'mistral-small-3.2-24b-instruct-2506',
];
export const ROUTER_MODELS = [
  'mistral-small-3.2-24b-instruct-2506',
  'qwen3.6-35b-a3b',
  'gemma-4-26b-a4b-it',
  'qwen3.8-27b',
];

/** The model that reads images, named when another one is asked to. */
export const IMAGE_MODEL = 'mistral-medium-3.5-128b';

export const CUSTOM_MODEL = 'custom';

/** The reasoning levels of the configuration (`reasoning` select). */
export const REASONING_LEVELS = ['none', 'low', 'medium', 'high'];

/** Every effort Scaleway knows, from the least to the most. */
const EFFORT_ORDER = ['none', 'low', 'medium', 'high', 'xhigh', 'max'];

/** A model id typed by hand (`llama-3.3-70b-instruct`, `qwen3-235b-a22b-instruct-2507`). */
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/;

/** A Scaleway Project ID: a UUID. */
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bounds of the `max_tokens` field, mirrored by the manifest. */
export const MAX_TOKENS_MIN = 1024;
export const MAX_TOKENS_MAX = 32000;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // The secret key of a Scaleway API key. A `secret` field: no default,
  // never logged.
  api_key: '',
  // The Project ID the requests and the bill go to; empty: the default project.
  project_id: '',
  // The model of the chat, the scene `ai.ask` action and the weekly digest.
  model: 'mistral-medium-3.5-128b',
  // The model of the intent router, which runs before every chat turn and must
  // answer within 20 s.
  fast_model: 'mistral-small-3.2-24b-instruct-2506',
  // The id used by a select set to "custom".
  custom_model: '',
  // How hard the chat model thinks.
  reasoning: 'low',
  // Output budget of one answer (reasoning included): a ceiling, only the
  // tokens written are billed.
  max_tokens: 8192,
};

/**
 * @description Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] - Config returned by the SDK.
 * @returns {object} The normalized config.
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const customModel = String(config.custom_model ?? '').trim();
  return {
    api_key: String(config.api_key ?? '').trim(),
    project_id: PROJECT_ID_PATTERN.test(String(config.project_id ?? '').trim())
      ? String(config.project_id).trim().toLowerCase()
      : '',
    model: pickModel(config.model, CHAT_MODELS, DEFAULT_CONFIG.model),
    fast_model: pickModel(config.fast_model, ROUTER_MODELS, DEFAULT_CONFIG.fast_model),
    custom_model: MODEL_ID_PATTERN.test(customModel) ? customModel : '',
    reasoning: REASONING_LEVELS.includes(config.reasoning)
      ? config.reasoning
      : DEFAULT_CONFIG.reasoning,
    max_tokens: clampInteger(config.max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX),
  };
}

/**
 * @description The model id to call for a select value.
 * @param {object} config - The normalized config.
 * @param {'model'|'fast_model'} key - Which select.
 * @returns {string|null} The API model id, null when "custom" has no id.
 */
export function resolveModel(config, key) {
  const value = config[key];
  if (value === CUSTOM_MODEL) {
    return config.custom_model || null;
  }
  return value;
}

/**
 * @description The display name of a model id.
 * @param {string} id - An API model id.
 * @returns {string} "Mistral Medium 3.5", or the id itself.
 */
export function presetName(id) {
  return MODELS[id]?.name ?? id;
}

/**
 * @description The `reasoning_effort` to send for a model and a wanted level.
 * Reasoning is ON by default on Scaleway for the models that reason (docs:
 * query-reasoning-models), so `none` is sent, not left out. A known model gets
 * the closest level it accepts (GPT-OSS cannot turn reasoning off: `none`
 * becomes `low`; Qwen 3.8 has `medium` and `xhigh`, not `high`), a model that does not
 * reason gets nothing; an unknown one gets the level as asked (a refusal makes
 * the chat drop it).
 * @param {string|null} model - The model id.
 * @param {string} level - `none`, `low`, `medium` or `high`.
 * @param {Array<string>|null} [known] - The efforts the public catalog gives
 * for this model, preferred to the presets.
 * @returns {string|undefined} The effort, undefined to send none.
 */
export function effortFor(model, level, known = null) {
  const efforts = Array.isArray(known) ? known : MODELS[model]?.efforts;
  if (!efforts) {
    return level;
  }
  const usable = efforts.filter((effort) => EFFORT_ORDER.includes(effort));
  if (usable.length === 0) {
    // A model that does not reason gets no parameter at all.
    return undefined;
  }
  if (usable.includes(level)) {
    return level;
  }
  const order = EFFORT_ORDER;
  const wanted = order.indexOf(level);
  // The closest level the model accepts; on a tie, the lower one (faster).
  return [...usable].sort(
    (a, b) =>
      Math.abs(order.indexOf(a) - wanted) - Math.abs(order.indexOf(b) - wanted) ||
      order.indexOf(a) - order.indexOf(b),
  )[0];
}

/**
 * @description The `max_tokens` to send: the configuration, raised to what
 * the caller asks, bounded by the model.
 * @param {string|null} model - The model id.
 * @param {number} configured - The `max_tokens` of the configuration.
 * @param {number} [asked] - The `max_tokens` of the core request.
 * @returns {number} Tokens.
 */
export function outputBudget(model, configured, asked = 0) {
  const wanted = Math.min(MAX_TOKENS_MAX, Math.max(configured, Number(asked) || 0));
  return Math.min(wanted, MODELS[model]?.maxOutput ?? MAX_TOKENS_MAX);
}

/**
 * @description A select value kept when offered by that select, else the default.
 * @param {unknown} value - The value.
 * @param {Array<string>} offered - The values of the select.
 * @param {string} fallback - The default.
 * @returns {string} A model id or "custom".
 */
function pickModel(value, offered, fallback) {
  if (value === CUSTOM_MODEL || offered.includes(value)) {
    return value;
  }
  return fallback;
}

/**
 * @description An integer within bounds.
 * @param {unknown} value - The value.
 * @param {number} min - The minimum.
 * @param {number} max - The maximum.
 * @returns {number} The integer.
 */
function clampInteger(value, min, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_CONFIG.max_tokens;
  }
  return Math.min(max, Math.max(min, number));
}
