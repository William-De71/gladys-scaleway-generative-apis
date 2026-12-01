# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - unreleased

### Added

- **ai:** the Gladys AI provider on Scaleway Generative APIs - Serverless, with the secret key of the administrator's Scaleway API key and an optional Project ID: the chat and its tool calls, the intent router, the scene "ask the AI" action and the weekly digest
- **models:** a chat model and a router model among Mistral Medium 3.5 (reads images), Qwen 3.8 27B, DeepSeek V4.1 Flash, Qwen 3.5 397B, GLM 5.3, Qwen 3.6 35B, Gemma 4 26B, Mistral Small 3.2 or any other chat model of Generative APIs; reasoning turned off for the router and set for the chat from the efforts the public catalog of Scaleway lists for each model, dropped for a model that refuses it
- **cost:** each answer priced in euros with the public prices of Scaleway (cached tokens included, read every 12 hours), per day and per month
- **scenes:** triggers when the assistant fails (key refused, rate limit, request too large, model unavailable, API unreachable) and when it answers again
- **widgets:** requests, tokens and estimated cost of the day, estimated cost of the month, tokens per day over 30 days, last answer and last error
- **configuration:** "Test the connection" button; connection status checked without spending anything, with a warning for a model past its end of life
- **i18n:** English, French, German and Spanish for the manifest, the runtime texts, the documentation and the README

[0.1.0]: https://github.com/William-De71/gladys-scaleway-generative-apis/releases/tag/v0.1.0
