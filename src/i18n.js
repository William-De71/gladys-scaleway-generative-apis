// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: connection statuses, the result of the test button, the widget.
// German says "du", Spanish "usted", like Gladys. Model names are never
// translated.
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // connection status and test action
  statusNoKey: {
    en: 'No Scaleway secret key: create an API key in the Scaleway console (Security and Identity, API keys) and paste its secret key in the configuration.',
    fr: 'Pas de clé secrète Scaleway : créez une clé d’API dans la console Scaleway (Sécurité et identité, Clés d’API) et collez sa clé secrète dans la configuration.',
    de: 'Kein geheimer Scaleway-Schlüssel: Erstelle einen API-Schlüssel in der Scaleway-Konsole (Security and Identity, API keys) und füge seinen Secret Key in die Konfiguration ein.',
    es: 'No hay clave secreta de Scaleway: cree una clave de API en la consola de Scaleway (Security and Identity, API keys) y pegue su clave secreta en la configuración.',
  },
  statusBadKey: {
    en: 'Scaleway refused the secret key (wrong, expired, revoked, or without the GenerativeApisModelAccess permission set), or the Project ID is not one of its projects.',
    fr: 'Scaleway a refusé la clé secrète (fausse, expirée, révoquée ou sans l’ensemble de permissions GenerativeApisModelAccess), ou l’ID de projet n’est pas l’un de ses projets.',
    de: 'Scaleway hat den Secret Key abgelehnt (falsch, abgelaufen, widerrufen oder ohne das Berechtigungsset GenerativeApisModelAccess), oder die Project ID gehört nicht zu seinen Projekten.',
    es: 'Scaleway ha rechazado la clave secreta (errónea, caducada, revocada o sin el conjunto de permisos GenerativeApisModelAccess), o el ID de proyecto no es uno de sus proyectos.',
  },
  statusNoModel: {
    en: '{model} is not served by Generative APIs - Serverless (wrong id or retired model): choose another model.',
    fr: '{model} n’est pas servi par Generative APIs - Serverless (identifiant faux ou modèle retiré) : choisissez un autre modèle.',
    de: '{model} wird von Generative APIs - Serverless nicht angeboten (falsche ID oder eingestelltes Modell): Wähle ein anderes Modell.',
    es: '{model} no está disponible en Generative APIs - Serverless (identificador erróneo o modelo retirado): elija otro modelo.',
  },
  statusNotChat: {
    en: '{model} is not a chat model (embeddings, OCR or transcription): choose a chat model.',
    fr: '{model} n’est pas un modèle de discussion (plongements, OCR ou transcription) : choisissez un modèle de discussion.',
    de: '{model} ist kein Chat-Modell (Embeddings, OCR oder Transkription): Wähle ein Chat-Modell.',
    es: '{model} no es un modelo de chat (embeddings, OCR o transcripción): elija un modelo de chat.',
  },
  warnEnding: {
    en: '{model} has reached its end of life at Scaleway: its requests now go to a successor model, choose a newer model.',
    fr: '{model} est en fin de vie chez Scaleway : ses requêtes partent désormais vers un modèle successeur, choisissez un modèle plus récent.',
    de: '{model} hat bei Scaleway sein Lebensende erreicht: Seine Anfragen gehen jetzt an ein Nachfolgemodell, wähle ein neueres Modell.',
    es: '{model} ha llegado al final de su vida útil en Scaleway: sus solicitudes van ahora a un modelo sucesor, elija un modelo más reciente.',
  },
  statusNoCustom: {
    en: 'A model is set to “Other model” but the model id field is empty or invalid.',
    fr: 'Un modèle est réglé sur « Autre modèle » mais le champ de l’identifiant est vide ou invalide.',
    de: 'Ein Modell steht auf „Anderes Modell“, aber das Feld der Modell-ID ist leer oder ungültig.',
    es: 'Un modelo está en «Otro modelo» pero el campo del identificador está vacío o no es válido.',
  },
  statusRateLimited: {
    en: 'Generative APIs rate limit reached (requests or tokens per minute of the organization or the project): try again in a minute.',
    fr: 'Limite de Generative APIs atteinte (requêtes ou jetons par minute de l’organisation ou du projet) : réessayez dans une minute.',
    de: 'Limit von Generative APIs erreicht (Anfragen oder Tokens pro Minute der Organisation oder des Projekts): Versuche es in einer Minute erneut.',
    es: 'Se ha alcanzado el límite de Generative APIs (solicitudes o tokens por minuto de la organización o del proyecto): inténtelo dentro de un minuto.',
  },
  statusTooLarge: {
    en: 'A request of the assistant is too large for Generative APIs: send smaller images.',
    fr: 'Une requête de l’assistant est trop grosse pour Generative APIs : envoyez des images plus petites.',
    de: 'Eine Anfrage des Assistenten ist zu groß für Generative APIs: Sende kleinere Bilder.',
    es: 'Una solicitud del asistente es demasiado grande para Generative APIs: envíe imágenes más pequeñas.',
  },
  statusUnreachable: {
    en: 'Cannot reach Scaleway (api.scaleway.ai): check the internet access of Gladys.',
    fr: 'Impossible de joindre Scaleway (api.scaleway.ai) : vérifiez l’accès Internet de Gladys.',
    de: 'Scaleway ist nicht erreichbar (api.scaleway.ai): Prüfe den Internetzugang von Gladys.',
    es: 'No se puede acceder a Scaleway (api.scaleway.ai): compruebe el acceso a Internet de Gladys.',
  },
  statusApiError: {
    en: 'Scaleway error: {detail}',
    fr: 'Erreur de Scaleway : {detail}',
    de: 'Scaleway-Fehler: {detail}',
    es: 'Error de Scaleway: {detail}',
  },
  statusInitFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: 'L’initialisation a échoué, consultez les journaux de l’intégration.',
    de: 'Die Initialisierung ist fehlgeschlagen, prüfe die Protokolle der Integration.',
    es: 'La inicialización ha fallado, consulte los registros de la integración.',
  },
  role_chat: { en: 'Chat', fr: 'Discussion', de: 'Chat', es: 'Chat' },
  role_router: { en: 'Router', fr: 'Routeur', de: 'Router', es: 'Enrutador' },
  testAnswered: {
    en: '{model} answered in {seconds} s.',
    fr: '{model} a répondu en {seconds} s.',
    de: '{model} hat in {seconds} s geantwortet.',
    es: '{model} ha respondido en {seconds} s.',
  },
  testRequestsLeft: {
    en: '{left} of {limit} requests left this minute.',
    fr: 'Il reste {left} requêtes sur {limit} pour cette minute.',
    de: 'In dieser Minute noch {left} von {limit} Anfragen.',
    es: 'Quedan {left} de {limit} solicitudes en este minuto.',
  },

  // widget
  widgetNoKey: {
    en: 'No Scaleway secret key yet: add it in the configuration of the integration, then choose Scaleway Generative APIs in Settings, Artificial Intelligence.',
    fr: 'Pas encore de clé secrète Scaleway : ajoutez-la dans la configuration de l’intégration, puis choisissez Scaleway Generative APIs dans Paramètres, Intelligence artificielle.',
    de: 'Noch kein geheimer Scaleway-Schlüssel: Füge ihn in der Konfiguration der Integration hinzu und wähle dann Scaleway Generative APIs unter Einstellungen, Künstliche Intelligenz.',
    es: 'Todavía no hay clave secreta de Scaleway: añádala en la configuración de la integración y luego elija Scaleway Generative APIs en Ajustes, Inteligencia artificial.',
  },
  tileRequestsToday: {
    en: 'Requests today',
    fr: 'Appels du jour',
    de: 'Anfragen heute',
    es: 'Solicitudes hoy',
  },
  tileTokensToday: {
    en: 'Tokens today',
    fr: 'Jetons du jour',
    de: 'Tokens heute',
    es: 'Tokens hoy',
  },
  tileCostToday: {
    en: 'Cost today',
    fr: 'Coût du jour',
    de: 'Kosten heute',
    es: 'Coste hoy',
  },
  tileCostMonth: {
    en: 'Month cost',
    fr: 'Coût du mois',
    de: 'Monatskosten',
    es: 'Coste del mes',
  },
  tileErrorsToday: {
    en: 'Errors today',
    fr: 'Erreurs du jour',
    de: 'Fehler heute',
    es: 'Errores hoy',
  },
  chartTokensTitle: {
    en: 'Thousands of tokens per day',
    fr: 'Milliers de jetons par jour',
    de: 'Tausend Tokens pro Tag',
    es: 'Miles de tokens por día',
  },
  chartTokensSeries: { en: 'Tokens', fr: 'Jetons', de: 'Tokens', es: 'Tokens' },
  buttonConsole: {
    en: 'Scaleway console',
    fr: 'Console Scaleway',
    de: 'Scaleway-Konsole',
    es: 'Consola de Scaleway',
  },
  rowState: { en: 'Scaleway', fr: 'Scaleway', de: 'Scaleway', es: 'Scaleway' },
  stateOk: { en: 'Answering', fr: 'Répond', de: 'Antwortet', es: 'Responde' },
  stateNoKey: {
    en: 'No API key',
    fr: 'Pas de clé d’API',
    de: 'Kein API-Schlüssel',
    es: 'Sin clave de API',
  },
  stateFailing: {
    en: 'Failing since {time}',
    fr: 'En erreur depuis {time}',
    de: 'Fehler seit {time}',
    es: 'Con errores desde {time}',
  },
  rowModels: { en: 'Models', fr: 'Modèles', de: 'Modelle', es: 'Modelos' },
  rowLastRequest: {
    en: 'Last request',
    fr: 'Dernière requête',
    de: 'Letzte Anfrage',
    es: 'Última solicitud',
  },
  valueLastRequest: {
    en: '{use}, {ago}',
    fr: '{use}, {ago}',
    de: '{use}, {ago}',
    es: '{use}, {ago}',
  },
  valueLastRequestTime: {
    en: '{use}, {ago} ({seconds} s)',
    fr: '{use}, {ago} ({seconds} s)',
    de: '{use}, {ago} ({seconds} s)',
    es: '{use}, {ago} ({seconds} s)',
  },
  rowLastError: {
    en: 'Last error',
    fr: 'Dernière erreur',
    de: 'Letzter Fehler',
    es: 'Último error',
  },
  use_chat: { en: 'chat', fr: 'discussion', de: 'Chat', es: 'chat' },
  use_router: { en: 'router', fr: 'routeur', de: 'Router', es: 'enrutador' },
  use_digest: {
    en: 'weekly digest',
    fr: 'résumé hebdo',
    de: 'Wochenrückblick',
    es: 'resumen semanal',
  },
  kind_auth: {
    en: 'key refused',
    fr: 'clé refusée',
    de: 'Schlüssel abgelehnt',
    es: 'clave rechazada',
  },
  kind_model: {
    en: 'model unavailable',
    fr: 'modèle indisponible',
    de: 'Modell nicht verfügbar',
    es: 'modelo no disponible',
  },
  kind_rate_limit: {
    en: 'rate limit',
    fr: 'limite de requêtes',
    de: 'Anfragelimit',
    es: 'límite de solicitudes',
  },
  kind_too_large: {
    en: 'request too large',
    fr: 'requête trop grosse',
    de: 'Anfrage zu groß',
    es: 'solicitud muy grande',
  },
  kind_request: {
    en: 'request refused',
    fr: 'requête refusée',
    de: 'Anfrage abgelehnt',
    es: 'solicitud rechazada',
  },
  kind_server: {
    en: 'Scaleway error',
    fr: 'erreur de Scaleway',
    de: 'Scaleway-Fehler',
    es: 'error de Scaleway',
  },
  kind_unreachable: {
    en: 'unreachable',
    fr: 'injoignable',
    de: 'nicht erreichbar',
    es: 'inaccesible',
  },
  kind_timeout: { en: 'too slow', fr: 'trop lent', de: 'zu langsam', es: 'demasiado lento' },

  // durations
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  justNow: { en: 'just now', fr: 'à l’instant', de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: {
    en: '{n} min ago',
    fr: 'il y a {n} min',
    de: 'vor {n} Min.',
    es: 'hace {n} min',
  },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: {
    en: '{n} days ago',
    fr: 'il y a {n} jours',
    de: 'vor {n} Tagen',
    es: 'hace {n} días',
  },
};

/**
 * @description Whether a value is a language of the integration.
 * @param {unknown} value - The value.
 * @returns {boolean} True for en, fr, de, es.
 */
function isLanguage(value) {
  return LANGUAGES.includes(value);
}

/**
 * @description A text in a language, with its values.
 * @param {string} key - A TEXTS key.
 * @param {string} language - The language (English when unknown).
 * @param {object} [values] - The values of the `{placeholders}`.
 * @returns {string} The text, the key itself when unknown.
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) {
    return key;
  }
  const template = entry[isLanguage(language) ? language : 'en'] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (whole, name) =>
    values[name] === undefined || values[name] === null ? '' : String(values[name]),
  );
}

/**
 * @description A text in the four languages.
 * @param {string|Function} key - A TEXTS key, or `(language) => text`.
 * @param {object|Function} [values] - The values, or `(language) => values`.
 * @returns {object} `{ en, fr, de, es }`.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function'
        ? key(language)
        : t(key, language, typeof values === 'function' ? values(language) : values),
    ]),
  );
}

/**
 * @description How long ago an instant was: "just now", "12 min ago", "3 h ago".
 * @param {number} at - The instant, in ms (0: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) {
    return t('never', language);
  }
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) {
    return t('justNow', language);
  }
  if (minutes < 60) {
    return t('minutesAgo', language, { n: minutes });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return t('hoursAgo', language, { n: hours });
  }
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

/**
 * @description A number in the format of a language.
 * @param {number} value - The number.
 * @param {string} language - The language.
 * @param {number} [decimals] - The decimals at most.
 * @returns {string} "12,5" in French.
 */
function formatNumber(value, language, decimals = 1) {
  if (!Number.isFinite(value)) {
    return '–';
  }
  return new Intl.NumberFormat(isLanguage(language) ? language : 'en', {
    maximumFractionDigits: decimals,
  }).format(value);
}

export { LANGUAGES, TEXTS, isLanguage, t, all, ago, formatNumber };
