# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** that makes **Scaleway Generative
APIs - Serverless** (open models such as Mistral, Qwen, DeepSeek, Gemma and
GLM, served from the Paris data centres of Scaleway, billed per token in
euros) the AI provider of a Gladys instance: a Node.js service (Node 22+, ESM,
no build step) in its own sandboxed Docker container, talking to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
and to the official API (`https://api.scaleway.ai[/<project id>]/v1`, OpenAI
compatible) with the secret key of the administrator's Scaleway API key. It
also reads the **public product catalog** of Scaleway
(`https://api.scaleway.com/product-catalog/v2alpha1/public-catalog/products`,
no key) for the prices, the reasoning efforts, the tasks and the lifecycle of
each model. Runtime dependency: the SDK only (plain `fetch`, no client
library). `type: "ai"`, Gladys 5.3.0+, `transports: ["cloud"]`,
`categories: ["assistants"]`. Not affiliated with Scaleway.

The contract (SDK README, "AI providers"): one OpenAI-compatible chat
completion in (`messages`, `tools`, `tool_choice`, `max_tokens`, `purpose`,
`categories`, no `model`), one OpenAI-compatible completion out. The agentic
loop (prompts, tools, history) runs in the core; this integration only picks
the model and prepares the request. **Never tested with a real key**: the 401
without a key, the 403 of a made-up key and the public catalog were captured
from the real API on 2026-12-01; the docs (GitHub `scaleway/docs-content`,
`pages/generative-apis/`, read the same day — the website answers 403 to
scripts) give the rest.

## Commands

```bash
npm install
npm test                                  # node --test; a fake Scaleway on 127.0.0.1
node --test test/chat.test.js             # one file
UPDATE_BASELINE=1 npm test                # rewrite test/fixtures/manifest.baseline.json (on purpose only)
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js              SDK wiring only (new GladysIntegration + createApp)
src/app.js            every handler: onAiChat, test button, widget, configuration,
                      status following the requests
src/chat.js           the AI provider: model per purpose, reasoning_effort per model
                      (always sent, `none` included), retry without it when refused,
                      images only to models that read them, cut answers, usage and
                      cost, hooks; refreshes the catalog in the background
src/convert.js        messages of the core -> Generative APIs: calls and results paired
                      (placeholder ids, lone calls, orphans, duplicates), images;
                      the answer bounded, reasoning never kept
src/catalog.js        GET /v1/models (the ids the key can call) + the public product
                      catalog (prices in euros per million tokens, efforts, images,
                      chat or not, lifecycle), both every 12 h
src/scaleway-api.js   fetch client: chat, models, products; project scope; rate limit
                      per model from the x-ratelimit-* headers; deadline, retries on
                      429 / 5xx / network with Retry-After, 413 never retried, keys masked
src/events.js         triggers: error (once per failure kind), recovered
src/usage.js          /data/usage.json: requests, tokens, cached tokens, estimated
                      cost per local day; costOf()
src/widgets.js        the usage widget (tokens, estimated cost in euros)
src/connection.js     status (GET /v1/models with the key, nothing spent; tasks and
                      end of life from the catalog) and the test button
src/config.js         model presets with their efforts / images / max output, custom id,
                      project id, reasoning, max_tokens; effortFor(), outputBudget()
src/i18n.js           runtime texts, en / fr / de / es
src/time.js           local days and times (TZ of Gladys, Intl only)
test/helpers/fake-scaleway.js   the fake Scaleway (chat, models, catalog, 401, 403)
test/fixtures/products.json     a subset of the public catalog, captured 2026-12-01
.github/scripts/release.mjs     version, changelog, bump (tested in test/)
```

## Rules

- **Every key users store is forever**: the keys of `config_schema` and the
  values of the `model` / `fast_model` / `reasoning` selects, `actions`, the
  widget, the triggers (fields, options, variables). `test/structure.test.js`
  compares them to `test/fixtures/manifest.baseline.json`: never update it to
  make a test pass without a documented migration. There is no scene action
  (the core's `ai.ask` already asks the provider); a future one starts with
  optional fields or defaults.
- **Model presets are Serverless model ids** (`mistral-medium-3.5-128b`,
  `mistral-small-3.2-24b-instruct-2506`): Scaleway deprecates a model at least
  a month before its end of life, then routes its requests to a model of
  similar price (docs: model-lifecycle). When a preset reaches its end of
  life, add the successor, move the default, and let `normalizeConfig` map the
  old stored value to the default (document it in the changelog). "Other
  model" covers the rest; a model the catalog marks as not chat (embeddings,
  OCR, transcription) is refused, one past its end of life only warns.
- **GPT-OSS 120B is not a preset**: the docs say the Chat Completions API does
  not support its tool calls yet ("use the Responses API"). Re-check before
  adding it.
- **Reasoning is on by default at Scaleway** (docs: query-reasoning-models):
  `reasoning_effort` is always sent to a model that reasons, `none` included —
  for the router, always `none` when the model accepts it. The accepted values
  come from the catalog (`supported_reasoning_values`), else from
  `MODELS[id].efforts`; the docs page and the catalog disagree (Qwen 3.5 / 3.6:
  `none` and `medium` only): the catalog wins, and `test/config.test.js` checks
  the presets against the captured catalog. A model that refuses
  `reasoning_effort` (400 / 422 naming it) is asked again without, and never
  gets it again until a restart. Never send `chat_template_kwargs`.
- **Never send unsupported parameters** (docs: using-chat-api): no `user`, `n`,
  `frequency_penalty`, `logit_bias`, `top_logprobs`, no `service_tier`,
  `include_reasoning` or `max_completion_tokens`; `max_tokens` counts the
  reasoning.
- **Deadlines of the core**: the ack is awaited 20 s for
  `intent-classification`, 120 s otherwise; the handler gives up at 18 s and
  110 s. Retries (429, 5xx, network) only while the deadline leaves room; a
  Retry-After longer than 8 s fails at once. A 413 is kind `too_large`, never
  retried.
- **Never fall back silently**: a failure throws (the core names it to the
  user); never answer from another provider or model, never return an empty
  turn.
- **Calls and results stay paired**: placeholder ids of the core (`unknown`,
  `tool_call_unknown`) get a stable made-up id, results take the open calls in
  order, a call left alone gets `MISSING_OUTPUT`, an orphan result is dropped.
- **The completion is bounded like the core does** (`validateAiCompletion`):
  `content` a string or null, at most 20 tool calls, names
  `^[a-zA-Z0-9_-]{1,64}$`, `arguments` a JSON string, ids at most 128
  characters. The `reasoning_content` / `reasoning` of an answer never reaches
  the core.
- **The cost is an estimate in euros before tax**: the real-time prices of the
  public catalog (region fr-par; never the batch offer, half price) times the
  `usage` of each answer, cached tokens at `input_cached_token` when the
  catalog gives one, else at the input price, so the estimate is never below
  the bill. The free tier (first million tokens) and the billing by 1,000
  tokens are left out. A model missing from the catalog costs nothing here
  (`costOf` returns null), never a made-up price. Say "estimated" wherever it
  is shown.
- **Scene events** once per transition: `error` when the failure kind changes,
  `recovered` at the first answer after. A refused request (`request` kind:
  HTTP 400, 422, image to a text model) starts nothing and does not change the
  status.
- **The secret key** is a `secret`: never logged, never in /data, never in an
  error message (`maskKeys` hides `Bearer …` and every UUID). Never call the
  API without a key; the public catalog is read without one.
- **The container rootfs is read-only.** Write only under `/data` (usage
  counters, written at most every 10 s and at shutdown).
- **Four languages.** Every user-facing text (manifest, `src/i18n.js`,
  `docs/*.md`, README) exists in en, fr, de, es; `test/i18n.test.js` checks it.
  German says "du", Spanish "usted". Tile labels stay within about 13
  characters (the dashboard truncates them).
- **Widget images.** After any change to a widget content, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Logo**: the Scaleway logo names the service only; keep the "not
  affiliated" notices.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  Below 1.0.0 until the maintainer runs Release with `release-as: 1.0.0`.
- **Changelog.** Ne jamais éditer CHANGELOG.md à la main, il est généré à la
  release. Écris le titre de PR comme la ligne que l'utilisateur lira.
- **Commits and PR titles** follow Conventional Commits, in English.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network.

## Pitfalls

- No key: **401** `{"error":{"code":401,"message":"missing 'Authorization'
header","type":"unauthorized"}}`; a wrong key, or one without the
  GenerativeApisModelAccess permission set: **403** `{"error":{"code":403,
"message":"insufficient permissions to access the resource","type":"forbidden"}}`,
  also on `GET /v1/models` (captured 2026-12-01). `GET /v1/models` with the key
  proves it without spending anything.
- Error bodies: `{ "error": { message, type, code } }` for recent models,
  `{ "object": "error", message, type }` for legacy ones (docs:
  understanding-errors); `errorMessageOf` reads both. 422 "Model Not Found" /
  "Missing Model" are kind `model`.
- Limits arrive as `x-ratelimit-limit-requests`, `x-ratelimit-remaining-requests`,
  `x-ratelimit-reset-requests` (a duration, "250ms") and the same for tokens,
  per minute (organization quota, project rate limit).
- The public catalog has one product per model, token type (`input_token`,
  `input_cached_token`, `output_token`) and consumption mode (`realtime`,
  `batch`); prices are `units` + `nanos` euros per `unit_of_measure.size`
  tokens (1,000). Two pages of 100 on 2026-12-01: read every page.
- The Scaleway website (docs, pricing) answers 403 to scripts; the docs are on
  GitHub (`scaleway/docs-content`), the prices in the public catalog.
- `AbortSignal.timeout` does not keep the process alive: a test that waits on
  it needs its own timer.
- `node --test` also runs `test/helpers/`: nothing starts on import.
- The validator of the Gladys core creates `gladys-development.duckdb` in the
  current folder: run it from elsewhere.
