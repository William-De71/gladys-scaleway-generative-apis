# Gladys Scaleway Generative APIs

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-scaleway-generative-apis?sort=semver)](https://github.com/William-De71/gladys-scaleway-generative-apis/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-scaleway-generative-apis/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-scaleway-generative-apis/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Scaleway Generative APIs pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) qui fait tourner l’assistant de Gladys sur **Scaleway Generative APIs** : des modèles ouverts (Mistral, Qwen, DeepSeek, Gemma…) servis depuis les centres de données de Scaleway à Paris, facturés au jeton en euros. Une fois choisie dans Paramètres → Intelligence artificielle, le modèle que vous avez choisi répond au chat, pilote vos appareils, crée des scènes, répond à l’action de scène « demander à l’IA » et rédige le résumé hebdomadaire — avec ou sans compte Gladys Plus.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sans lien avec Scaleway. **Pas encore testée avec une vraie clé** : les réponses sans clé et avec une fausse clé (401, 403) et le catalogue public des produits ont été relevés sur la vraie API le 1er décembre 2026, le reste suit la documentation officielle ; les tests tournent contre une fausse API construite à partir d’eux. Retours bienvenus.

## Fonctionnalités

- **Fournisseur d’IA** (`type: "ai"`, Gladys 5.3+) : chaque requête d’IA de Gladys part vers Generative APIs - Serverless — le chat avec ses appels d’outils, le routeur d’intention, l’action de scène « demander à l’IA », le résumé hebdomadaire.
- **Deux modèles** : un modèle de chat (Mistral Medium 3.5 par défaut, lit les images du chat) et un modèle de routeur (Mistral Small 3.2, qui ne réfléchit pas), parmi Mistral Medium 3.5, Qwen 3.8 27B, DeepSeek V4.1 Flash, Qwen 3.5 397B, GLM 5.3, Qwen 3.6 35B, Gemma 4 26B, Mistral Small 3.2 ou tout autre identifiant de modèle de discussion.
- **Niveau de réflexion** du modèle du chat (désactivée, faible, moyenne, élevée), ramené aux niveaux que le catalogue public de Scaleway donne pour chaque modèle ; coupée pour le routeur (la réflexion est active par défaut chez Scaleway).
- **ID de projet facultatif** : les requêtes, les limites et la facture vont vers ce projet.
- **Coût estimé en euros** : chaque réponse est chiffrée avec les prix publics de Scaleway (entrée, entrée en cache, sortie), par jour et par mois.
- **Déclencheurs de scène** : l’assistant est en erreur (clé refusée, limite de requêtes, requête trop grosse, modèle indisponible, API injoignable) et répond de nouveau — une fois par panne.
- **Widget de tableau de bord** : requêtes, jetons et coût estimé du jour, coût estimé du mois, jetons par jour sur 30 jours, dernière réponse et dernière erreur.
- Bouton **Tester la connexion** ; l’écran de configuration indique si Scaleway accepte la clé et si les deux modèles sont des modèles de discussion qu’il sert, sans rien dépenser, et prévient d’un modèle en fin de vie.
- Anglais, français, allemand et espagnol.

## Fonctionnement

![Architecture : Gladys parle au conteneur de l’intégration, qui parle à Scaleway en HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "requête d’IA (format OpenAI) par WebSocket" --> I[conteneur gladys-scaleway-generative-apis]
  I -- "réponse, événements de scène, widget" --> G
  I -- "HTTPS /v1/chat/completions" --> S[Generative APIs api.scaleway.ai]
  I -- "HTTPS /v1/models (vérification de la clé)" --> S
  I -- "HTTPS catalogue public, sans clé (prix, niveaux)" --> C[api.scaleway.com]
  S -- "fait tourner le modèle à Paris" --> M[Mistral, Qwen, DeepSeek, Gemma…]
```

Toute la boucle agentique (prompts, outils, historique, redimensionnement des images) reste dans Gladys ; l’intégration choisit le modèle et prépare chaque requête et sa réponse :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant S as Generative APIs
  U->>G: « Allume le salon »
  G->>I: requête du routeur (purpose intent-classification)
  I->>S: mistral-small-3.2-24b-instruct-2506, sans réflexion
  S-->>I: « devices » + en-têtes x-ratelimit
  I-->>G: réponse
  G->>I: requête du chat avec les outils d’appareils, tool_choice required
  I->>S: mistral-medium-3.5-128b, reasoning_effort none
  S-->>I: appel d’outil device_set_value
  I-->>G: réponse avec tool_calls
  G->>G: exécute l’outil, ajoute le résultat
  G->>I: requête du chat avec le résultat de l’outil
  I->>S: même modèle, historique
  S-->>I: « Le salon est allumé. » + usage
  I-->>G: réponse (usage chiffré en euros)
  G->>U: « Le salon est allumé. »
```

Ce que l’intégration gère : appels d’outils et résultats toujours appariés (les identifiants que Gladys écrit pour un appel qui n’en a pas, comme `unknown`, en reçoivent un stable ; un appel resté seul reçoit un résultat de remplacement), le niveau de réflexion le plus proche de ce que chaque modèle accepte (Scaleway active la réflexion par défaut, donc `none` est envoyé explicitement ; GPT-OSS ne peut pas la couper, Mistral Small ne réfléchit jamais, un modèle qui refuse le paramètre ne le reçoit plus), la réflexion que Scaleway renvoie dans `message.reasoning_content` tenue hors de l’historique, et les bornes que Gladys impose à une réponse. Un 429 ou un 5xx est relancé tant que le temps d’attente du cœur le permet (18 s pour le routeur, 110 s pour le chat) ; une longue attente ou une requête trop grosse échoue tout de suite avec sa raison.

### Transport

`transports: ["cloud"]` : les requêtes partent vers `api.scaleway.ai` en HTTPS, et les prix publics sont lus sur `api.scaleway.com` sans clé. **Scaleway voit chaque message du chat, l’historique, les définitions et résultats des outils (l’état des appareils que l’assistant lit) et les images du chat**, et les réponses pilotent vos appareils et vos scènes. Scaleway indique appliquer une politique de zéro rétention, n’entraîner aucun modèle avec et les traiter à Paris (il peut garder jusqu’à deux semaines une requête qui provoque une erreur serveur). Gladys ne bascule jamais sur Gladys Plus quand Scaleway échoue : le chat dit ce qui ne va pas. `/data` ne garde que les compteurs du widget.

## Modèles

| Choix               | Identifiant                           | Usage                                                               | Réflexion                  |
| ------------------- | ------------------------------------- | ------------------------------------------------------------------- | -------------------------- |
| Mistral Medium 3.5  | `mistral-medium-3.5-128b`             | Chat (défaut), lit les images (1,50 € / 7,50 € le M)                | désactivée, élevée         |
| Qwen 3.8 27B        | `qwen3.8-27b`                         | Chat, lit les images (0,60 € / 3,30 €, cache 0,12 €)                | désactivée à xhigh         |
| DeepSeek V4.1 Flash | `deepseek-v4.1-flash-1017`            | Chat, lit les images (0,60 € / 1,80 €, cache 0,12 €)                | désactivée, low, high, max |
| Qwen 3.5 397B       | `qwen3.5-397b-a17b`                   | Chat, lit les images, le plus gros (0,60 € / 3,60 €)                | désactivée, moyenne        |
| GLM 5.3             | `glm-5.3`                             | Chat, sans images (1,80 € / 5,50 €)                                 | désactivée, low, high, max |
| Qwen 3.6 35B        | `qwen3.6-35b-a3b`                     | Chat léger ou routeur, lit les images (0,25 € / 1,50 €)             | désactivée, moyenne        |
| Gemma 4 26B         | `gemma-4-26b-a4b-it`                  | Chat léger ou routeur, lit les images (0,25 € / 0,50 €)             | désactivée, moyenne        |
| Mistral Small 3.2   | `mistral-small-3.2-24b-instruct-2506` | Routeur (défaut) ou chat rapide, lit les images (0,15 € / 0,35 €)   | aucune                     |
| Autre modèle        | votre identifiant                     | Tout modèle de discussion de Generative APIs qui appelle des outils | selon le catalogue         |

Prix HT par million de jetons en entrée / sortie, d’après le catalogue public du 1er décembre 2026 ; l’intégration les relit toutes les 12 heures, avec les niveaux de réflexion et le cycle de vie de chaque modèle. GPT-OSS 120B est écarté : la documentation indique qu’il n’appelle pas d’outils par l’API Chat Completions. Scaleway déprécie un modèle au moins un mois avant sa fin de vie, puis envoie ses requêtes vers un modèle de prix voisin : le statut le signale, et « Autre modèle » prend un successeur. Le statut indique quand un modèle choisi n’est pas servi, ou n’est pas un modèle de discussion.

## Scènes et widget

![Le widget de consommation : requêtes, jetons, coût estimé et erreurs du jour, coût estimé du mois, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

- **Déclencheur « Scaleway : l’assistant est en erreur »** : variables `kind` (`auth`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model` ; filtre par type. Une requête refusée (HTTP 400, un modèle qui ne lit pas une image) ne concerne que cette requête et ne déclenche rien.
- **Déclencheur « Scaleway : l’assistant répond de nouveau »** : variable `down_minutes`.
- **Widget « Conso IA Scaleway »** : compté par l’intégration à partir de l’`usage` de chaque réponse et des prix publics, en euros HT, sans le million de jetons offert ; les requêtes faites hors de Gladys avec la même clé n’y sont pas, et la facture Scaleway reste la référence.
- Pas d’action de scène propre : l’action « demander à l’IA » de Gladys interroge déjà le modèle choisi ici.

Exemples :

- _Quand l’assistant est en erreur_ (type `auth`) → envoyer un message Telegram à l’administrateur : « la clé Scaleway a été refusée, créez-en une nouvelle ».
- _Quand l’assistant répond de nouveau_ → envoyer « l’assistant est revenu après `{{down_minutes}}` minutes ».
- _Quand l’assistant est en erreur_ (type `rate_limit`) → envoyer un e-mail : « relevez la limite du projet dans la console Scaleway ».

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (fournisseurs d’IA) ; les instances plus anciennes ne peuvent pas installer l’intégration.
- Un compte Scaleway avec un moyen de paiement, et une clé d’API d’un utilisateur ou d’une application qui a l’ensemble de permissions **GenerativeApisModelAccess** (console → Sécurité et identité → Clés d’API) ; l’intégration utilise sa **clé secrète**.

### Prix et limites

- **Le premier million de jetons est offert**, ensuite au jeton, selon le modèle (voir Modèles), facturé par tranche de 1 000 jetons. Un tour de chat fait au moins deux requêtes (routeur, puis chat), davantage quand des outils sont appelés. Cockpit, dans la console, affiche les jetons par modèle.
- **Quotas de l’organisation** en jetons et requêtes par minute (limites de base avec un moyen de paiement, plus hautes une fois l’identité vérifiée), plus les **limites de projet** et **budgets par utilisateur** que vous pouvez fixer dans la console (Generative APIs → Rate limit). Un 429 est relancé dans le temps que le cœur accorde.
- Aucun plafond de dépense ne peut être fixé : utilisez les alertes de facturation, les limites de projet ou les budgets par utilisateur.

## Installation

- **Depuis le store** : Intégrations → Scaleway Generative APIs → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-scaleway-generative-apis`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton               | Défaut             | Signification                                                                          |
| ----------------------------- | ------------------ | -------------------------------------------------------------------------------------- |
| Clé secrète                   | —                  | Obligatoire, un secret : plus jamais affichée, jamais journalisée                      |
| ID du projet                  | —                  | Facultatif ; vide, le projet par défaut de l’organisation                              |
| Modèle du chat                | Mistral Medium 3.5 | Chat, création de scènes, résumé hebdomadaire                                          |
| Modèle du routeur             | Mistral Small 3.2  | Trie chaque message avant la réponse, en moins de 20 s                                 |
| Identifiant de l’autre modèle | —                  | Utilisé quand un modèle est réglé sur « Autre modèle »                                 |
| Réflexion                     | faible             | Du modèle du chat ; le routeur reçoit la réflexion coupée quand son modèle le permet   |
| Longueur maximale             | 8192 jetons        | Réflexion comprise, bornée par chaque modèle ; seuls les jetons écrits sont facturés   |
| Tester la connexion           | —                  | Une réponse courte de chaque modèle, avec son temps et les requêtes restantes (minute) |

## Utilisation

1. Dans Gladys (Intégrations → Scaleway Generative APIs → Configuration) : collez la clé secrète, choisissez les modèles ; appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Scaleway Generative APIs** comme fournisseur.
3. Parlez à Gladys dans le chat ; ajoutez le widget à un tableau de bord ; utilisez les déclencheurs dans vos scènes.

## Développement

```bash
npm install
npm test                       # node --test, un faux Scaleway sur 127.0.0.1, jamais le réseau
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournies par Gladys en mode développeur), et l’intégration lit `TZ`. `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le client HTTP (erreurs, projet, en-têtes de limites, nouveaux essais, délais), le catalogue public et ses prix, la conversion dans les deux sens (`validateAiCompletion` du SDK, appariement), le gestionnaire du chat (modèle par usage, réflexion, paramètre refusé, coût), les déclencheurs, les compteurs, le widget (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK. `test/structure.test.js` fige chaque clé que les utilisateurs enregistrent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version à partir des [Conventional Commits](https://www.conventionalcommits.org/fr/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour terminer une release.
- Après la première release, rendez le paquet `ghcr.io` public (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, les modèles choisis et le message de **Tester la connexion**. Ne collez jamais votre clé secrète.

## Contribuer

Les issues et pull requests sont bienvenues, surtout de la part de personnes qui ont une clé Scaleway : une requête qui échoue (sans la clé) aide beaucoup. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez chaque clé enregistrée inchangée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. La clé secrète est un champ `secret` : jamais journalisée, jamais écrite dans `/data`, envoyée seulement à `api.scaleway.ai` en HTTPS.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (la configuration avec son statut), `ai-settings.png` (Scaleway Generative APIs choisi dans Paramètres → Intelligence artificielle), `chat.png` (un chat qui allume un appareil), `widget.png` (le widget de consommation sur un tableau de bord).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Scaleway est une marque de Scaleway SAS ; les noms des modèles appartiennent à leurs propriétaires. Ce projet n’est ni affilié à Scaleway, ni approuvé ni parrainé par lui. Merci à la documentation et au SDK de Gladys, et à la documentation de Scaleway.
