# Gladys Scaleway Generative APIs

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-scaleway-generative-apis?sort=semver)](https://github.com/William-De71/gladys-scaleway-generative-apis/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-scaleway-generative-apis/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-scaleway-generative-apis/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Scaleway Generative APIs für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com), die den Assistenten von Gladys auf **Scaleway Generative APIs** laufen lässt: offene Modelle (Mistral, Qwen, DeepSeek, Gemma …) aus den Rechenzentren von Scaleway in Paris, pro Token in Euro abgerechnet. Sobald sie unter Einstellungen → Künstliche Intelligenz gewählt ist, beantwortet das gewählte Modell den Chat, steuert deine Geräte, erstellt Szenen, beantwortet die Szenenaktion „KI fragen“ und schreibt den Wochenrückblick — mit oder ohne Gladys-Plus-Konto.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Scaleway verbunden. **Noch nicht mit einem echten Schlüssel getestet**: Die Antworten ohne Schlüssel und mit falschem Schlüssel (401, 403) und der öffentliche Produktkatalog wurden am 1. Dezember 2026 von der echten API aufgezeichnet, der Rest folgt der offiziellen Dokumentation; die Tests laufen gegen eine daraus gebaute Fake-API. Rückmeldungen willkommen.

## Funktionen

- **KI-Anbieter** (`type: "ai"`, Gladys 5.3+): Jede KI-Anfrage von Gladys geht an Generative APIs - Serverless — der Chat mit seinen Werkzeugaufrufen, der Intent-Router, die Szenenaktion „KI fragen“, der Wochenrückblick.
- **Zwei Modelle**: ein Chat-Modell (standardmäßig Mistral Medium 3.5, liest die Chat-Bilder) und ein Router-Modell (Mistral Small 3.2, das nicht nachdenkt), aus Mistral Medium 3.5, Qwen 3.8 27B, DeepSeek V4.1 Flash, Qwen 3.5 397B, GLM 5.3, Qwen 3.6 35B, Gemma 4 26B, Mistral Small 3.2 oder jeder anderen ID eines Chat-Modells.
- **Nachdenk-Stufe** des Chat-Modells (aus, niedrig, mittel, hoch), auf die Stufen abgebildet, die der öffentliche Katalog von Scaleway für jedes Modell nennt; für den Router abgeschaltet (bei Scaleway ist das Nachdenken standardmäßig an).
- **Optionale Project ID**: Anfragen, Limits und Rechnung gehen an dieses Projekt.
- **Geschätzte Kosten in Euro**: Jede Antwort wird mit den öffentlichen Preisen von Scaleway bewertet (Eingabe, Eingabe aus dem Cache, Ausgabe), pro Tag und pro Monat.
- **Szenenauslöser**: Der Assistent hat einen Fehler (Schlüssel abgelehnt, Anfragelimit, Anfrage zu groß, Modell nicht verfügbar, API nicht erreichbar) und antwortet wieder — einmal pro Ausfall.
- **Dashboard-Widget**: Anfragen, Tokens und geschätzte Kosten des Tages, geschätzte Kosten des Monats, Tokens pro Tag über 30 Tage, letzte Antwort und letzter Fehler.
- Schaltfläche **Verbindung testen**; der Konfigurationsbildschirm zeigt, ob Scaleway den Schlüssel annimmt und ob beide Modelle Chat-Modelle sind, die es anbietet, ohne etwas auszugeben, und warnt vor einem Modell am Lebensende.
- Englisch, Französisch, Deutsch und Spanisch.

## Funktionsweise

![Architektur: Gladys spricht mit dem Container der Integration, der per HTTPS mit Scaleway spricht (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "KI-Anfrage (OpenAI-Format) per WebSocket" --> I[Container gladys-scaleway-generative-apis]
  I -- "Antwort, Szenenereignisse, Widget" --> G
  I -- "HTTPS /v1/chat/completions" --> S[Generative APIs api.scaleway.ai]
  I -- "HTTPS /v1/models (Schlüsselprüfung)" --> S
  I -- "HTTPS öffentlicher Katalog, ohne Schlüssel (Preise, Stufen)" --> C[api.scaleway.com]
  S -- "führt das Modell in Paris aus" --> M[Mistral, Qwen, DeepSeek, Gemma …]
```

Die ganze agentische Schleife (Prompts, Werkzeuge, Verlauf, Bildverkleinerung) bleibt in Gladys; die Integration wählt das Modell und bereitet jede Anfrage und ihre Antwort vor:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant S as Generative APIs
  U->>G: „Schalte das Wohnzimmer ein“
  G->>I: Router-Anfrage (purpose intent-classification)
  I->>S: mistral-small-3.2-24b-instruct-2506, ohne Nachdenken
  S-->>I: „devices“ + x-ratelimit-Header
  I-->>G: Antwort
  G->>I: Chat-Anfrage mit den Gerätewerkzeugen, tool_choice required
  I->>S: mistral-medium-3.5-128b, reasoning_effort none
  S-->>I: Werkzeugaufruf device_set_value
  I-->>G: Antwort mit tool_calls
  G->>G: führt das Werkzeug aus, fügt das Ergebnis hinzu
  G->>I: Chat-Anfrage mit dem Werkzeugergebnis
  I->>S: dasselbe Modell, Verlauf
  S-->>I: „Das Wohnzimmer ist an.“ + usage
  I-->>G: Antwort (usage in Euro bewertet)
  G->>U: „Das Wohnzimmer ist an.“
```

Was die Integration übernimmt: Werkzeugaufrufe und Ergebnisse immer gepaart (die IDs, die Gladys für einen Aufruf ohne ID schreibt, etwa `unknown`, bekommen eine stabile; ein allein gebliebener Aufruf bekommt ein Ersatzergebnis), die Nachdenk-Stufe, die dem am nächsten kommt, was jedes Modell annimmt (Scaleway schaltet das Nachdenken standardmäßig ein, daher wird `none` ausdrücklich gesendet; GPT-OSS kann es nicht abschalten, Mistral Small denkt nie nach, ein Modell, das den Parameter ablehnt, bekommt ihn nicht mehr), das Nachdenken, das Scaleway in `message.reasoning_content` zurückgibt, bleibt aus dem Verlauf heraus, und die Grenzen, die Gladys einer Antwort setzt. Ein 429 oder 5xx wird wiederholt, solange die Wartezeit des Kerns es erlaubt (18 s für den Router, 110 s für den Chat); eine lange Wartezeit oder eine zu große Anfrage scheitert sofort mit ihrem Grund.

### Transport

`transports: ["cloud"]`: Die Anfragen gehen per HTTPS an `api.scaleway.ai`, die öffentlichen Preise werden ohne Schlüssel von `api.scaleway.com` gelesen. **Scaleway sieht jede Chat-Nachricht, den Verlauf, die Werkzeugdefinitionen und -ergebnisse (den Zustand der Geräte, die der Assistent liest) und die Chat-Bilder**, und die Antworten steuern deine Geräte und Szenen. Scaleway gibt an, eine Zero-Data-Retention-Richtlinie anzuwenden, kein Modell damit zu trainieren und sie in Paris zu verarbeiten (eine Anfrage, die einen Serverfehler auslöst, kann bis zu zwei Wochen aufbewahrt werden). Gladys weicht nie auf Gladys Plus aus, wenn Scaleway scheitert: Der Chat sagt, was nicht stimmt. `/data` enthält nur die Zähler des Widgets.

## Modelle

| Auswahl             | Modell-ID                             | Einsatz                                                               | Nachdenken          |
| ------------------- | ------------------------------------- | --------------------------------------------------------------------- | ------------------- |
| Mistral Medium 3.5  | `mistral-medium-3.5-128b`             | Chat (Standard), liest Bilder (1,50 € / 7,50 € pro M)                 | aus, hoch           |
| Qwen 3.8 27B        | `qwen3.8-27b`                         | Chat, liest Bilder (0,60 € / 3,30 €, Cache 0,12 €)                    | aus bis xhigh       |
| DeepSeek V4.1 Flash | `deepseek-v4.1-flash-1017`            | Chat, liest Bilder (0,60 € / 1,80 €, Cache 0,12 €)                    | aus, low, high, max |
| Qwen 3.5 397B       | `qwen3.5-397b-a17b`                   | Chat, liest Bilder, das größte (0,60 € / 3,60 €)                      | aus, mittel         |
| GLM 5.3             | `glm-5.3`                             | Chat, keine Bilder (1,80 € / 5,50 €)                                  | aus, low, high, max |
| Qwen 3.6 35B        | `qwen3.6-35b-a3b`                     | Leichter Chat oder Router, liest Bilder (0,25 € / 1,50 €)             | aus, mittel         |
| Gemma 4 26B         | `gemma-4-26b-a4b-it`                  | Leichter Chat oder Router, liest Bilder (0,25 € / 0,50 €)             | aus, mittel         |
| Mistral Small 3.2   | `mistral-small-3.2-24b-instruct-2506` | Router (Standard) oder schneller Chat, liest Bilder (0,15 € / 0,35 €) | keines              |
| Anderes Modell      | deine ID                              | Jedes Chat-Modell von Generative APIs mit Function Calling            | laut Katalog        |

Nettopreise pro Million Eingabe- / Ausgabe-Tokens laut öffentlichem Katalog vom 1. Dezember 2026; die Integration liest sie alle 12 Stunden neu, mit den Nachdenk-Stufen und dem Lebenszyklus jedes Modells. GPT-OSS 120B ist nicht dabei: Laut Dokumentation ruft es über die Chat-Completions-API keine Werkzeuge auf. Scaleway kündigt ein Modell mindestens einen Monat vor seinem Lebensende ab und leitet seine Anfragen danach an ein Modell ähnlichen Preises weiter: Der Status warnt davor, und „Anderes Modell“ nimmt einen Nachfolger. Der Status zeigt, wenn ein gewähltes Modell nicht angeboten wird oder kein Chat-Modell ist.

## Szenen und Widget

![Das Nutzungs-Widget: Anfragen, Tokens, geschätzte Kosten und Fehler des Tages, geschätzte Kosten des Monats, Tokens pro Tag, Modelle, letzte Anfrage und letzter Fehler (generierte Illustration, kein Screenshot)](docs/assets/widgets.de.png)

- **Auslöser „Scaleway: Der Assistent hat einen Fehler“**: Variablen `kind` (`auth`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; Filter nach Art. Eine abgelehnte Anfrage (HTTP 400, ein Modell, das kein Bild liest) betrifft nur diese Anfrage und löst nichts aus.
- **Auslöser „Scaleway: Der Assistent antwortet wieder“**: Variable `down_minutes`.
- **Widget „Scaleway-KI-Nutzung“**: von der Integration aus der `usage` jeder Antwort und den öffentlichen Preisen gezählt, in Euro netto, ohne die kostenlose Million Tokens; Anfragen außerhalb von Gladys mit demselben Schlüssel sind nicht enthalten, maßgeblich bleibt die Scaleway-Rechnung.
- Keine eigene Szenenaktion: Die Aktion „KI fragen“ von Gladys fragt bereits das hier gewählte Modell.

Beispiele:

- _Wenn der Assistent einen Fehler hat_ (Art `auth`) → eine Telegram-Nachricht an den Administrator senden: „Der Scaleway-Schlüssel wurde abgelehnt, erstelle einen neuen“.
- _Wenn der Assistent wieder antwortet_ → „Der Assistent ist nach `{{down_minutes}}` Minuten zurück“ senden.
- _Wenn der Assistent einen Fehler hat_ (Art `rate_limit`) → eine E-Mail senden: „Erhöhe das Limit des Projekts in der Scaleway-Konsole“.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (KI-Anbieter); ältere Instanzen können die Integration nicht installieren.
- Ein Scaleway-Konto mit Zahlungsmethode und ein API-Schlüssel eines Benutzers oder einer Anwendung mit dem Berechtigungsset **GenerativeApisModelAccess** (Konsole → Security and Identity → API keys); die Integration nutzt seinen **Secret Key**.

### Preis und Limits

- **Die erste Million Tokens ist kostenlos**, danach pro Token, je nach Modell (siehe Modelle), abgerechnet in Schritten von 1.000 Tokens. Ein Chat-Durchgang ergibt mindestens zwei Anfragen (Router, dann Chat), mehr, wenn Werkzeuge aufgerufen werden. Cockpit in der Konsole zeigt die Tokens pro Modell.
- **Kontingente der Organisation** in Tokens und Anfragen pro Minute (Basis-Limits mit Zahlungsmethode, höher nach bestätigter Identität), dazu die **Projekt-Limits** und **Benutzerbudgets**, die du in der Konsole festlegen kannst (Generative APIs → Rate limit). Ein 429 wird innerhalb der vom Kern gewährten Zeit wiederholt.
- Eine Ausgabenobergrenze lässt sich nicht festlegen: Nutze Abrechnungswarnungen, Projekt-Limits oder Benutzerbudgets.

## Installation

- **Aus dem Store**: Integrationen → Scaleway Generative APIs → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-scaleway-generative-apis`.
- **Entwicklermodus**: Starte `npm start` mit den von Gladys gelieferten Variablen (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche | Standard           | Bedeutung                                                                                     |
| ---------------------- | ------------------ | --------------------------------------------------------------------------------------------- |
| Secret Key             | —                  | Pflicht, ein Geheimnis: wird nie wieder angezeigt, nie protokolliert                          |
| Project ID             | —                  | Optional; leer nutzt das Standardprojekt der Organisation                                     |
| Chat-Modell            | Mistral Medium 3.5 | Chat, Szenenerstellung, Wochenrückblick                                                       |
| Router-Modell          | Mistral Small 3.2  | Sortiert jede Nachricht vor der Antwort, innerhalb von 20 s                                   |
| ID des anderen Modells | —                  | Wird genutzt, wenn ein Modell auf „Anderes Modell“ steht                                      |
| Nachdenken             | niedrig            | Des Chat-Modells; der Router bekommt das Nachdenken abgeschaltet, wenn sein Modell es erlaubt |
| Maximale Antwortlänge  | 8192 Tokens        | Nachdenken inbegriffen, je Modell begrenzt; nur geschriebene Tokens werden berechnet          |
| Verbindung testen      | —                  | Eine kurze Antwort jedes Modells, mit seiner Zeit und den übrigen Anfragen (Minute)           |

## Verwendung

1. In Gladys (Integrationen → Scaleway Generative APIs → Konfiguration): Füge den Secret Key ein, wähle die Modelle; drücke **Verbindung testen**.
2. Einstellungen → **Künstliche Intelligenz**: Wähle **Scaleway Generative APIs** als Anbieter.
3. Sprich mit Gladys im Chat; füge das Widget einem Dashboard hinzu; nutze die Auslöser in deinen Szenen.

## Entwicklung

```bash
npm install
npm test                       # node --test, ein nachgebildetes Scaleway auf 127.0.0.1, nie das Netz
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ`. `DEBUG=gladys-integration-sdk` zeigt die Protokolle des SDK.

Die Tests decken den HTTP-Client (Fehler, Projekt, Limit-Header, Wiederholungen, Fristen), den öffentlichen Katalog und seine Preise, die Umwandlung in beide Richtungen (`validateAiCompletion` des SDK, Paarung), den Chat-Handler (Modell je Zweck, Nachdenken, abgelehnter Parameter, Kosten), die Auslöser, die Zähler, das Widget (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das nachgebildete Gladys des SDK ab. `test/structure.test.js` friert jeden Schlüssel ein, den Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/de/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: auf Englisch, für den Benutzer schreiben (`pr-title.yml` prüft ihn). `CHANGELOG.md` nie von Hand bearbeiten.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die `v*`-Tags; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starten Sie sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das `ghcr.io`-Paket öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, den gewählten Modellen und der Meldung von **Verbindung testen**. Füge nie deinen Secret Key ein.

## Mitwirken

Issues und Pull Requests sind willkommen, besonders von Leuten mit einem Scaleway-Schlüssel: Eine fehlschlagende Anfrage (ohne den Schlüssel) hilft sehr. Führe vor einem Pull Request `npm run format:check && npm run lint && npm test` aus und lass jeden gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Sicherheitslücken bitte vertraulich melden. Der Secret Key ist ein `secret`-Feld: nie protokolliert, nie in `/data` geschrieben, nur per HTTPS an `api.scaleway.ai` gesendet.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Konfiguration mit ihrem Status), `ai-settings.png` (Scaleway Generative APIs unter Einstellungen → Künstliche Intelligenz gewählt), `chat.png` (ein Chat, der ein Gerät einschaltet), `widget.png` (das Nutzungs-Widget auf einem Dashboard).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Scaleway ist eine Marke der Scaleway SAS; Modellnamen gehören ihren Inhabern. Dieses Projekt ist nicht mit Scaleway verbunden, nicht von Scaleway unterstützt oder gesponsert. Danke an die Dokumentation und das SDK von Gladys sowie an die Dokumentation von Scaleway.
