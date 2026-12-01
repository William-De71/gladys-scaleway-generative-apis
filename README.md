# Gladys Scaleway Generative APIs

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-scaleway-generative-apis?sort=semver)](https://github.com/William-De71/gladys-scaleway-generative-apis/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-scaleway-generative-apis/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-scaleway-generative-apis/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Scaleway Generative APIs for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration that runs the assistant of Gladys on **Scaleway Generative APIs**: open models (Mistral, Qwen, DeepSeek, Gemma…) served from the data centres of Scaleway in Paris, billed per token in euros. Once selected in Settings → Artificial Intelligence, the model you chose answers the chat, controls your devices, creates scenes, answers the "ask the AI" scene action and writes the weekly digest — with or without a Gladys Plus account.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Scaleway. **Not tested with a real key yet**: the answers without a key and with a wrong key (401, 403) and the public product catalog were captured from the real API on 1 December 2026, the rest follows the official documentation; the tests run against a fake API built from them. Feedback welcome.

## Features

- **AI provider** (`type: "ai"`, Gladys 5.3+): every AI request of Gladys goes to Generative APIs - Serverless — the chat with its tool calls, the intent router, the scene "ask the AI" action, the weekly digest.
- **Two models**: a chat model (Mistral Medium 3.5 by default, reads the chat images) and a router model (Mistral Small 3.2, which does not reason), among Mistral Medium 3.5, Qwen 3.8 27B, DeepSeek V4.1 Flash, Qwen 3.5 397B, GLM 5.3, Qwen 3.6 35B, Gemma 4 26B, Mistral Small 3.2 or any other chat model id.
- **Reasoning level** of the chat model (off, low, medium, high), mapped to the efforts the public catalog of Scaleway lists for each model; turned off for the router (reasoning is on by default at Scaleway).
- **Optional Project ID**: the requests, the rate limits and the bill go to that project.
- **Estimated cost in euros**: each answer is priced with the public prices of Scaleway (input, cached input, output), per day and per month.
- **Scene triggers**: the assistant fails (key refused, rate limit, request too large, model unavailable, API unreachable) and answers again — once per failure.
- **Dashboard widget**: requests, tokens and estimated cost of the day, estimated cost of the month, tokens per day over 30 days, last answer and last error.
- **Test the connection** button; the configuration screen shows whether Scaleway accepts the key and whether both models are chat models it serves, without spending anything, and warns about a model past its end of life.
- English, French, German and Spanish.

## How it works

![Architecture: Gladys talks to the integration container, which talks to Scaleway over HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format) over WebSocket" --> I[gladys-scaleway-generative-apis container]
  I -- "completion, scene events, widget" --> G
  I -- "HTTPS /v1/chat/completions" --> S[Generative APIs api.scaleway.ai]
  I -- "HTTPS /v1/models (key check)" --> S
  I -- "HTTPS public product catalog, no key (prices, efforts)" --> C[api.scaleway.com]
  S -- "runs the model in Paris" --> M[Mistral, Qwen, DeepSeek, Gemma…]
```

The whole agentic loop (prompts, tools, history, image resizing) stays in Gladys; the integration picks the model and prepares each request and its answer:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant S as Generative APIs
  U->>G: "Turn on the living room"
  G->>I: router request (purpose intent-classification)
  I->>S: mistral-small-3.2-24b-instruct-2506, no reasoning
  S-->>I: "devices" + x-ratelimit headers
  I-->>G: completion
  G->>I: chat request with the device tools, tool_choice required
  I->>S: mistral-medium-3.5-128b, reasoning_effort none
  S-->>I: tool call device_set_value
  I-->>G: completion with tool_calls
  G->>G: runs the tool, adds the result
  G->>I: chat request with the tool result
  I->>S: same model, history
  S-->>I: "The living room is on." + usage
  I-->>G: completion (usage priced in euros)
  G->>U: "The living room is on."
```

What the integration handles: tool calls and results always paired (the ids Gladys writes for calls without one, such as `unknown`, get stable ones; a lone call gets a placeholder result), the reasoning effort closest to what each model accepts (Scaleway turns reasoning on by default, so `none` is sent explicitly; GPT-OSS cannot turn it off, Mistral Small never reasons, a model that refuses the parameter no longer gets it), the reasoning that Scaleway returns in `message.reasoning_content` kept out of the history, and the bounds Gladys puts on a completion. A 429 or a 5xx is retried while the time the core waits allows it (18 s for the router, 110 s for the chat); a long wait or a request too large fails at once with its reason.

### Transport

`transports: ["cloud"]`: the requests go to `api.scaleway.ai` over HTTPS, and the public prices are read from `api.scaleway.com` without a key. **Scaleway sees every chat message, the history, the tool definitions and results (the state of the devices the assistant reads) and the chat images**, and the answers drive your devices and scenes. Scaleway says it applies a zero data retention policy, trains no model on them and processes them in Paris (it may keep for up to two weeks a request that causes a server error). Gladys never falls back to Gladys Plus when Scaleway fails: the chat says what is wrong. `/data` only keeps the usage counters of the widget.

## Models

| Choice              | Model id                              | Use                                                         | Reasoning           |
| ------------------- | ------------------------------------- | ----------------------------------------------------------- | ------------------- |
| Mistral Medium 3.5  | `mistral-medium-3.5-128b`             | Chat (default), reads images (€1.50 / €7.50 per M)          | off, high           |
| Qwen 3.8 27B        | `qwen3.8-27b`                         | Chat, reads images (€0.60 / €3.30, cached €0.12)            | off to xhigh        |
| DeepSeek V4.1 Flash | `deepseek-v4.1-flash-1017`            | Chat, reads images (€0.60 / €1.80, cached €0.12)            | off, low, high, max |
| Qwen 3.5 397B       | `qwen3.5-397b-a17b`                   | Chat, reads images, the largest (€0.60 / €3.60)             | off, medium         |
| GLM 5.3             | `glm-5.3`                             | Chat, no images (€1.80 / €5.50)                             | off, low, high, max |
| Qwen 3.6 35B        | `qwen3.6-35b-a3b`                     | Light chat or router, reads images (€0.25 / €1.50)          | off, medium         |
| Gemma 4 26B         | `gemma-4-26b-a4b-it`                  | Light chat or router, reads images (€0.25 / €0.50)          | off, medium         |
| Mistral Small 3.2   | `mistral-small-3.2-24b-instruct-2506` | Router (default) or fast chat, reads images (€0.15 / €0.35) | none                |
| Other model         | your id                               | Any chat model of Generative APIs that calls functions      | as the catalog says |

Prices per million input / output tokens before tax, from the public catalog on 1 December 2026; the integration reads them again every 12 hours, with the reasoning efforts and the lifecycle of each model. GPT-OSS 120B is left out: the docs say it does not call tools through the Chat Completions API. Scaleway deprecates a model at least a month before its end of life, then routes its requests to a model of similar price: the status warns about it, and "Other model" takes a successor. The status says when a chosen model is not served, or is not a chat model.

## Scenes and widget

![The usage widget: requests, tokens, estimated cost and errors of the day, estimated cost of the month, tokens per day, models, last request and last error (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

- **Trigger "Scaleway: the assistant fails"**: variables `kind` (`auth`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filter by kind. A refused request (HTTP 400, a model that cannot read an image) is about that request only and starts nothing.
- **Trigger "Scaleway: the assistant answers again"**: variable `down_minutes`.
- **Widget "Scaleway AI usage"**: counted by the integration from the `usage` of each answer and the public prices, in euros before tax, without the free million tokens; requests made outside Gladys with the same key are not in it, and the Scaleway bill stays the reference.
- No scene action of its own: the "ask the AI" action of Gladys already asks the model chosen here.

Examples:

- _When the assistant fails_ (kind `auth`) → send a Telegram message to the administrator: "the Scaleway key was refused, create a new one".
- _When the assistant answers again_ → send "the assistant is back after `{{down_minutes}}` minutes".
- _When the assistant fails_ (kind `rate_limit`) → send an e-mail: "raise the rate limit of the project in the Scaleway console".

## Requirements

- Gladys Assistant **5.3.0** or later (AI providers); older instances cannot install the integration.
- A Scaleway account with a payment method, and an API key of a user or an application with the **GenerativeApisModelAccess** permission set (console → Security and Identity → API keys); the integration uses its **secret key**.

### Price and limits

- **The first million tokens are free**, then per token, per model (see Models), billed by 1,000 tokens. A chat turn makes at least two requests (router, then chat), more when tools are called. Cockpit in the console shows the tokens per model.
- **Organization quotas** in tokens and requests per minute (base limits with a payment method, higher once the identity is verified), plus the **project rate limits** and **user budgets** you can set in the console (Generative APIs → Rate limit). A 429 is retried within the time the core allows.
- No spending cap can be set: use billing alerts, project rate limits or user budgets.

## Installation

- **From the store**: Integrations → Scaleway Generative APIs → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-scaleway-generative-apis`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default            | Meaning                                                                        |
| --------------------- | ------------------ | ------------------------------------------------------------------------------ |
| Secret key            | —                  | Required, a secret: never shown again, never logged                            |
| Project ID            | —                  | Optional; empty uses the default project of the organization                   |
| Chat model            | Mistral Medium 3.5 | Chat, scene creation, weekly digest                                            |
| Router model          | Mistral Small 3.2  | Sorts every message before the answer, within 20 s                             |
| Other model id        | —                  | Used when a model is set to "Other model"                                      |
| Reasoning             | low                | Of the chat model; the router gets reasoning off when its model allows it      |
| Maximum answer length | 8192 tokens        | Reasoning included, bounded by each model; only the tokens written are billed  |
| Test the connection   | —                  | One short answer from each model, with its time and the requests left (minute) |

## Usage

1. In Gladys (Integrations → Scaleway Generative APIs → Configuration): paste the secret key, choose the models; press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **Scaleway Generative APIs** as the provider.
3. Talk to Gladys in the chat; add the widget to a dashboard; use the triggers in your scenes.

## Development

```bash
npm install
npm test                       # node --test, a fake Scaleway on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ`. `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the HTTP client (errors, project scope, rate limit headers, retries, deadlines), the public catalog and its prices, the conversion both ways (`validateAiCompletion` of the SDK, pairing), the chat handler (models per purpose, reasoning, refused parameter, cost), the triggers, the usage counters, the widget (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK. `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the models chosen and the message of **Test the connection**. Never paste your secret key.

## Contributing

Issues and pull requests are welcome, especially from people with a Scaleway key: a failing request (without the key) helps a lot. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The secret key is a `secret` field: never logged, never written to `/data`, sent only to `api.scaleway.ai` over HTTPS.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the configuration with its status), `ai-settings.png` (Scaleway Generative APIs chosen in Settings → Artificial Intelligence), `chat.png` (a chat that switches a device on), `widget.png` (the usage widget on a dashboard).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Scaleway is a trademark of Scaleway SAS; model names belong to their owners. This project is not affiliated with, endorsed or sponsored by Scaleway. Thanks to the Gladys documentation and SDK, and to the Scaleway documentation.
