# Scaleway Generative APIs

## Présentation

Cette intégration fait tourner l’assistant de Gladys sur **Scaleway Generative APIs**, le service d’IA de Scaleway : des modèles ouverts (Mistral, Qwen, DeepSeek, Gemma…) servis depuis ses centres de données de Paris, facturés au jeton. Une fois choisie dans **Paramètres → Intelligence artificielle**, toutes les requêtes d’IA de Gladys partent vers Generative APIs : le chat et les appareils qu’il pilote, les scènes qu’il crée, l’action de scène « demander à l’IA » et le résumé hebdomadaire. Elle fonctionne avec ou sans compte Gladys Plus.

Elle ajoute aussi deux déclencheurs de scène (l’assistant est en erreur, l’assistant répond de nouveau) et un widget de tableau de bord avec les requêtes, les jetons et un **coût estimé en euros** du jour et du mois.

Sans lien avec Scaleway. Pas encore testée avec une vraie clé : les retours sont bienvenus.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un compte **Scaleway** avec un **moyen de paiement** : les limites de débit de base s’appliquent dès qu’il est enregistré, et montent une fois l’identité vérifiée.
- Une **clé d’API** : console Scaleway → **Sécurité et identité → Clés d’API** → **Générer une clé d’API**, pour un utilisateur ou une application qui a l’ensemble de permissions **GenerativeApisModelAccess** (ou être propriétaire de l’organisation). Copiez la **clé secrète** (un UUID) : elle n’est affichée qu’une fois ; une date d’expiration est facultative.
- **Prix** : le premier million de jetons est offert, ensuite au jeton, en euros HT, différent pour chaque modèle (par exemple Mistral Medium 3.5 : 1,50 € par million de jetons en entrée et 7,50 € en sortie ; Mistral Small 3.2 : 0,15 € et 0,35 €, prix publics de décembre 2026). Un message du chat fait au moins deux requêtes (routeur, puis chat). La facture Scaleway reste la référence.
- **Limites** : des jetons et des requêtes par minute pour l’organisation, plus les limites et budgets facultatifs que vous fixez par projet dans la console (Generative APIs → onglet **Rate limit**).
- Ce qui sort de chez vous : chaque message du chat, l’historique, les outils que Gladys propose et leurs résultats (l’état des appareils que l’assistant consulte) et les images du chat partent vers Scaleway en HTTPS. Scaleway indique appliquer une politique de zéro rétention des requêtes, ne jamais les utiliser pour entraîner un modèle et les traiter en France ; il peut garder jusqu’à deux semaines une requête qui provoque une erreur serveur, pour l’analyser. Les réponses pilotent vos appareils et créent des scènes.

## Configuration

| Champ ou bouton                          | Défaut             | Rôle                                                                                        |
| ---------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------- |
| Clé secrète                              | —                  | Obligatoire. Plus jamais affichée, jamais journalisée                                       |
| ID du projet (facultatif)                | —                  | Vide : le projet par défaut. Sinon les requêtes et la facture vont vers ce projet           |
| Modèle du chat                           | Mistral Medium 3.5 | Répond au chat, crée les scènes, rédige le résumé hebdomadaire                              |
| Modèle du routeur                        | Mistral Small 3.2  | Trie chaque message avant la réponse et doit répondre en moins de 20 secondes               |
| Identifiant de l’autre modèle            | —                  | Seulement pour « Autre modèle » : l’identifiant exact d’un modèle de discussion (outils !)  |
| Réflexion du modèle du chat              | Faible             | Plus de réflexion, de meilleures scènes, des réponses plus lentes qui consomment plus       |
| Longueur maximale d’une réponse (jetons) | 8192               | Un plafond, réflexion comprise, borné par chaque modèle : seuls les jetons écrits comptent  |
| Tester la connexion                      | —                  | Une réponse courte de chaque modèle avec son temps et les requêtes restantes pour la minute |

Le statut de l’écran de configuration indique si Scaleway accepte la clé et si les deux modèles sont des modèles de discussion servis par Generative APIs, sans rien dépenser.

## Utilisation

1. Intégrations → **Scaleway Generative APIs** → Configuration : collez la clé secrète, gardez les modèles par défaut, appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Scaleway Generative APIs**.
3. Parlez à Gladys dans le chat : « allume le salon », « quelle température dans la chambre ? », « crée une scène qui ferme les volets au coucher du soleil ».

### Choisir les modèles

- **Mistral Medium 3.5** (défaut du chat) : le modèle de Mistral AI, multilingue, appelle les outils et **lit les images** du chat ; le plus cher de la liste.
- **Qwen 3.8 27B** et **DeepSeek V4.1 Flash** : capables avec les outils, lisent les images, et coûtent moins cher (les jetons déjà vus sont facturés au tarif du cache).
- **Qwen 3.5 397B**, **Qwen 3.6 35B** et **Gemma 4 26B** : d’autres modèles qui lisent les images ; **GLM 5.3** ne lit pas les images.
- **Mistral Small 3.2** (défaut du routeur) : ne réfléchit pas, répond vite, lit les images et appelle les outils ; un bon modèle de chat aussi pour une petite maison, pour 0,15 € / 0,35 € le million de jetons.
- **Autre modèle** : tout identifiant d’un modèle de discussion de la [liste des modèles pris en charge](https://www.scaleway.com/en/docs/generative-apis/model-capabilities/supported-models/) qui sait appeler des outils, par exemple `qwen3-235b-a22b-instruct-2507`. Un modèle de plongements, d’OCR ou de transcription est refusé tout de suite. GPT-OSS 120B n’est pas proposé : chez Scaleway, il n’appelle pas d’outils par l’API Chat Completions.

Chez Scaleway, les modèles qui réfléchissent le font **par défaut** : l’intégration envoie donc toujours un niveau, « désactivée » compris, et la réflexion est coupée pour le routeur. Chaque modèle reçoit le niveau le plus proche de ceux qu’il accepte, d’après le catalogue public de Scaleway (Mistral Medium 3.5 n’a que « désactivée » et « élevée » : « faible » donne « désactivée ») ; Mistral Small 3.2 ne réfléchit jamais. Si un modèle refuse le paramètre, l’intégration l’envoie sans, à partir de là.

### Widget du tableau de bord

Le widget **Conso IA Scaleway** affiche les requêtes, les jetons, le coût estimé et les erreurs du jour, le coût estimé du mois, les jetons par jour sur 30 jours, si Scaleway répond, les modèles, la dernière requête et la dernière erreur, et un lien vers la console. Le coût est **estimé** par l’intégration d’après les prix publics de Scaleway, relus toutes les 12 heures (en euros HT, sans le million de jetons offert) : la facture reste la référence, et les requêtes faites hors de Gladys avec la même clé n’y sont pas.

![Le widget de consommation : requêtes, jetons, coût estimé et erreurs du jour, coût estimé du mois, jetons par jour, modèles, dernière requête et dernière erreur (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-scaleway-generative-apis/main/docs/assets/widgets.fr.png)

### Scènes

- **Déclencheur « Scaleway : l’assistant est en erreur »** : une fois par panne (clé refusée, limite de requêtes, requête trop grosse, modèle indisponible, API injoignable, trop lent, erreur de Scaleway), avec le type, le message, la requête et le modèle.
- **Déclencheur « Scaleway : l’assistant répond de nouveau »** : la première réponse après une panne, avec les minutes de panne.

Pas d’action de scène propre : l’action « demander à l’IA » de Gladys interroge déjà le modèle choisi ici. Exemples : quand l’assistant est en erreur parce que la clé est refusée, envoyer un message Telegram à l’administrateur ; quand il répond de nouveau, lui dire combien de minutes la panne a duré.

## Dépannage

- **« Scaleway a refusé la clé secrète »** : la clé est fausse, expirée ou révoquée, son utilisateur ou son application n’a pas l’ensemble de permissions GenerativeApisModelAccess, ou l’ID du projet n’est pas l’un de ses projets.
- **« Limite de Generative APIs atteinte »** : patientez une minute ; ajoutez un moyen de paiement ou vérifiez votre identité pour des limites plus hautes, ou relevez la limite du projet dans la console.
- **« … n’est pas servi par Generative APIs - Serverless »** : l’identifiant est faux ou le modèle a été retiré.
- **« … est en fin de vie chez Scaleway »** : ses requêtes partent déjà vers un modèle successeur ; choisissez un modèle plus récent.
- **« cannot read images »** : choisissez Mistral Medium 3.5 comme modèle du chat.
- **« The answer was cut at max_tokens »** : augmentez la longueur maximale d’une réponse.
- Journaux : Paramètres → Supervision, les journaux de l’intégration. Ne partagez jamais votre clé secrète.
