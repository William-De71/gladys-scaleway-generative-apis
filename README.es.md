# Gladys Scaleway Generative APIs

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-scaleway-generative-apis?sort=semver)](https://github.com/William-De71/gladys-scaleway-generative-apis/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-scaleway-generative-apis/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-scaleway-generative-apis/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Scaleway Generative APIs para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) que hace funcionar el asistente de Gladys en **Scaleway Generative APIs**: modelos abiertos (Mistral, Qwen, DeepSeek, Gemma…) servidos desde los centros de datos de Scaleway en París, facturados por token en euros. Una vez elegida en Ajustes → Inteligencia artificial, el modelo que haya elegido responde al chat, controla sus dispositivos, crea escenas, responde a la acción de escena «preguntar a la IA» y redacta el resumen semanal — con o sin cuenta Gladys Plus.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con Scaleway. **Todavía no se ha probado con una clave real**: las respuestas sin clave y con una clave errónea (401, 403) y el catálogo público de productos se capturaron de la API real el 1 de diciembre de 2026, el resto sigue la documentación oficial; las pruebas se ejecutan contra una API falsa construida a partir de ellos. Los comentarios son bienvenidos.

## Funciones

- **Proveedor de IA** (`type: "ai"`, Gladys 5.3+): cada solicitud de IA de Gladys va a Generative APIs - Serverless — el chat con sus llamadas a herramientas, el enrutador de intenciones, la acción de escena «preguntar a la IA», el resumen semanal.
- **Dos modelos**: un modelo de chat (Mistral Medium 3.5 por defecto, lee las imágenes del chat) y un modelo de enrutador (Mistral Small 3.2, que no razona), entre Mistral Medium 3.5, Qwen 3.8 27B, DeepSeek V4.1 Flash, Qwen 3.5 397B, GLM 5.3, Qwen 3.6 35B, Gemma 4 26B, Mistral Small 3.2 o cualquier otro identificador de modelo de chat.
- **Nivel de razonamiento** del modelo del chat (desactivado, bajo, medio, alto), ajustado a los niveles que el catálogo público de Scaleway indica para cada modelo; desactivado para el enrutador (el razonamiento está activo por defecto en Scaleway).
- **ID de proyecto opcional**: las solicitudes, los límites y la factura van a ese proyecto.
- **Coste estimado en euros**: cada respuesta se valora con los precios públicos de Scaleway (entrada, entrada en caché, salida), por día y por mes.
- **Disparadores de escena**: el asistente falla (clave rechazada, límite de solicitudes, solicitud demasiado grande, modelo no disponible, API inaccesible) y vuelve a responder — una vez por fallo.
- **Widget del panel**: solicitudes, tokens y coste estimado del día, coste estimado del mes, tokens por día durante 30 días, última respuesta y último error.
- Botón **Probar la conexión**; la pantalla de configuración indica si Scaleway acepta la clave y si los dos modelos son modelos de chat que sirve, sin gastar nada, y avisa de un modelo al final de su vida útil.
- Inglés, francés, alemán y español.

## Funcionamiento

![Arquitectura: Gladys habla con el contenedor de la integración, que habla con Scaleway por HTTPS (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "solicitud de IA (formato OpenAI) por WebSocket" --> I[contenedor gladys-scaleway-generative-apis]
  I -- "respuesta, eventos de escena, widget" --> G
  I -- "HTTPS /v1/chat/completions" --> S[Generative APIs api.scaleway.ai]
  I -- "HTTPS /v1/models (comprobación de la clave)" --> S
  I -- "HTTPS catálogo público, sin clave (precios, niveles)" --> C[api.scaleway.com]
  S -- "ejecuta el modelo en París" --> M[Mistral, Qwen, DeepSeek, Gemma…]
```

Todo el bucle agéntico (prompts, herramientas, historial, redimensionado de imágenes) se queda en Gladys; la integración elige el modelo y prepara cada solicitud y su respuesta:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant S as Generative APIs
  U->>G: «Enciende el salón»
  G->>I: solicitud del enrutador (purpose intent-classification)
  I->>S: mistral-small-3.2-24b-instruct-2506, sin razonamiento
  S-->>I: «devices» + cabeceras x-ratelimit
  I-->>G: respuesta
  G->>I: solicitud del chat con las herramientas de dispositivos, tool_choice required
  I->>S: mistral-medium-3.5-128b, reasoning_effort none
  S-->>I: llamada a la herramienta device_set_value
  I-->>G: respuesta con tool_calls
  G->>G: ejecuta la herramienta, añade el resultado
  G->>I: solicitud del chat con el resultado de la herramienta
  I->>S: mismo modelo, historial
  S-->>I: «El salón está encendido.» + usage
  I-->>G: respuesta (usage valorado en euros)
  G->>U: «El salón está encendido.»
```

Lo que gestiona la integración: llamadas a herramientas y resultados siempre emparejados (los identificadores que Gladys escribe para una llamada sin él, como `unknown`, reciben uno estable; una llamada sola recibe un resultado de sustitución), el nivel de razonamiento más cercano a lo que admite cada modelo (Scaleway activa el razonamiento por defecto, así que `none` se envía explícitamente; GPT-OSS no puede desactivarlo, Mistral Small nunca razona, un modelo que rechaza el parámetro deja de recibirlo), el razonamiento que Scaleway devuelve en `message.reasoning_content` queda fuera del historial, y los límites que Gladys impone a una respuesta. Un 429 o un 5xx se reintenta mientras el tiempo de espera del núcleo lo permita (18 s para el enrutador, 110 s para el chat); una espera larga o una solicitud demasiado grande falla de inmediato con su motivo.

### Transporte

`transports: ["cloud"]`: las solicitudes van a `api.scaleway.ai` por HTTPS, y los precios públicos se leen en `api.scaleway.com` sin clave. **Scaleway ve cada mensaje del chat, el historial, las definiciones y resultados de las herramientas (el estado de los dispositivos que lee el asistente) y las imágenes del chat**, y las respuestas controlan sus dispositivos y escenas. Scaleway afirma aplicar una política de retención cero, no entrenar ningún modelo con ellos y tratarlos en París (puede conservar hasta dos semanas una solicitud que provoque un error del servidor). Gladys nunca recurre a Gladys Plus cuando Scaleway falla: el chat dice qué ocurre. `/data` solo guarda los contadores del widget.

## Modelos

| Opción              | Identificador                         | Uso                                                                      | Razonamiento                |
| ------------------- | ------------------------------------- | ------------------------------------------------------------------------ | --------------------------- |
| Mistral Medium 3.5  | `mistral-medium-3.5-128b`             | Chat (predeterminado), lee imágenes (1,50 € / 7,50 € por M)              | desactivado, alto           |
| Qwen 3.8 27B        | `qwen3.8-27b`                         | Chat, lee imágenes (0,60 € / 3,30 €, caché 0,12 €)                       | desactivado a xhigh         |
| DeepSeek V4.1 Flash | `deepseek-v4.1-flash-1017`            | Chat, lee imágenes (0,60 € / 1,80 €, caché 0,12 €)                       | desactivado, low, high, max |
| Qwen 3.5 397B       | `qwen3.5-397b-a17b`                   | Chat, lee imágenes, el más grande (0,60 € / 3,60 €)                      | desactivado, medio          |
| GLM 5.3             | `glm-5.3`                             | Chat, sin imágenes (1,80 € / 5,50 €)                                     | desactivado, low, high, max |
| Qwen 3.6 35B        | `qwen3.6-35b-a3b`                     | Chat ligero o enrutador, lee imágenes (0,25 € / 1,50 €)                  | desactivado, medio          |
| Gemma 4 26B         | `gemma-4-26b-a4b-it`                  | Chat ligero o enrutador, lee imágenes (0,25 € / 0,50 €)                  | desactivado, medio          |
| Mistral Small 3.2   | `mistral-small-3.2-24b-instruct-2506` | Enrutador (predeterminado) o chat rápido, lee imágenes (0,15 € / 0,35 €) | ninguno                     |
| Otro modelo         | su identificador                      | Cualquier modelo de chat de Generative APIs que llame a funciones        | según el catálogo           |

Precios sin impuestos por millón de tokens de entrada / salida, según el catálogo público del 1 de diciembre de 2026; la integración los relee cada 12 horas, con los niveles de razonamiento y el ciclo de vida de cada modelo. GPT-OSS 120B queda fuera: la documentación indica que no llama a herramientas a través de la API Chat Completions. Scaleway declara obsoleto un modelo al menos un mes antes del final de su vida útil y luego envía sus solicitudes a un modelo de precio similar: el estado lo avisa, y «Otro modelo» toma un sucesor. El estado indica cuándo un modelo elegido no está disponible o no es un modelo de chat.

## Escenas y widget

![El widget de consumo: solicitudes, tokens, coste estimado y errores del día, coste estimado del mes, tokens por día, modelos, última solicitud y último error (ilustración generada, no una captura de pantalla)](docs/assets/widgets.es.png)

- **Disparador «Scaleway: el asistente falla»**: variables `kind` (`auth`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filtro por tipo. Una solicitud rechazada (HTTP 400, un modelo que no lee una imagen) solo afecta a esa solicitud y no dispara nada.
- **Disparador «Scaleway: el asistente vuelve a responder»**: variable `down_minutes`.
- **Widget «Consumo IA Scaleway»**: contado por la integración a partir del `usage` de cada respuesta y de los precios públicos, en euros sin impuestos, sin el millón de tokens gratuito; las solicitudes hechas fuera de Gladys con la misma clave no están incluidas, y la factura de Scaleway sigue siendo la referencia.
- Sin acción de escena propia: la acción «preguntar a la IA» de Gladys ya pregunta al modelo elegido aquí.

Ejemplos:

- _Cuando el asistente falla_ (tipo `auth`) → enviar un mensaje de Telegram al administrador: «la clave de Scaleway se ha rechazado, cree una nueva».
- _Cuando el asistente vuelve a responder_ → enviar «el asistente ha vuelto tras `{{down_minutes}}` minutos».
- _Cuando el asistente falla_ (tipo `rate_limit`) → enviar un correo: «suba el límite del proyecto en la consola de Scaleway».

## Requisitos

- Gladys Assistant **5.3.0** o posterior (proveedores de IA); las instancias más antiguas no pueden instalar la integración.
- Una cuenta de Scaleway con un método de pago, y una clave de API de un usuario o una aplicación con el conjunto de permisos **GenerativeApisModelAccess** (consola → Security and Identity → API keys); la integración usa su **clave secreta**.

### Precio y límites

- **El primer millón de tokens es gratuito**, después por token, según el modelo (ver Modelos), facturado por tramos de 1.000 tokens. Un turno de chat hace al menos dos solicitudes (enrutador y luego chat), más cuando se llaman herramientas. Cockpit, en la consola, muestra los tokens por modelo.
- **Cuotas de la organización** en tokens y solicitudes por minuto (límites básicos con un método de pago, más altos una vez verificada la identidad), más los **límites de proyecto** y **presupuestos por usuario** que puede fijar en la consola (Generative APIs → Rate limit). Un 429 se reintenta dentro del tiempo que concede el núcleo.
- No se puede fijar un tope de gasto: use las alertas de facturación, los límites de proyecto o los presupuestos por usuario.

## Instalación

- **Desde la tienda**: Integraciones → Scaleway Generative APIs → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-scaleway-generative-apis`.
- **Modo desarrollador**: ejecute `npm start` con las variables que proporciona Gladys (ver Desarrollo).

## Configuración

| Campo o botón                 | Predeterminado     | Significado                                                                            |
| ----------------------------- | ------------------ | -------------------------------------------------------------------------------------- |
| Clave secreta                 | —                  | Obligatoria, un secreto: nunca se vuelve a mostrar ni se registra                      |
| ID del proyecto               | —                  | Opcional; vacío usa el proyecto predeterminado de la organización                      |
| Modelo del chat               | Mistral Medium 3.5 | Chat, creación de escenas, resumen semanal                                             |
| Modelo del enrutador          | Mistral Small 3.2  | Clasifica cada mensaje antes de la respuesta, en menos de 20 s                         |
| Identificador del otro modelo | —                  | Se usa cuando un modelo está en «Otro modelo»                                          |
| Razonamiento                  | bajo               | Del modelo del chat; al enrutador se le desactiva cuando su modelo lo permite          |
| Longitud máxima               | 8192 tokens        | Razonamiento incluido, acotada por cada modelo; solo se facturan los tokens escritos   |
| Probar la conexión            | —                  | Una respuesta corta de cada modelo, con su tiempo y las solicitudes restantes (minuto) |

## Uso

1. En Gladys (Integraciones → Scaleway Generative APIs → Configuración): pegue la clave secreta, elija los modelos; pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Scaleway Generative APIs** como proveedor.
3. Hable con Gladys en el chat; añada el widget a un panel; use los disparadores en sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test, un Scaleway simulado en 127.0.0.1, nunca la red
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg a partir de docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que Gladys da en modo desarrollador), y la integración lee `TZ`. `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cliente HTTP (errores, proyecto, cabeceras de límites, reintentos, plazos), el catálogo público y sus precios, la conversión en ambos sentidos (`validateAiCompletion` del SDK, emparejamiento), el gestor del chat (modelo por uso, razonamiento, parámetro rechazado, coste), los disparadores, los contadores, el widget (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de publicación y toda la integración contra el Gladys simulado del SDK. `test/structure.test.js` congela cada clave que guardan los usuarios.

## Proceso de publicación

![Cadena de publicación (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` ejecuta la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/es/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de publicación, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). No edite nunca `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: unos rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación hace push con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución lanzada desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera publicación, haga público el paquete de `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, los modelos elegidos y el mensaje de **Probar la conexión**. No pegue nunca su clave secreta.

## Contribuir

Las issues y pull requests son bienvenidas, sobre todo de personas con una clave de Scaleway: una solicitud que falla (sin la clave) ayuda mucho. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request y mantenga sin cambios cada clave guardada (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La clave secreta es un campo `secret`: nunca se registra, nunca se escribe en `/data` y solo se envía a `api.scaleway.ai` por HTTPS.

## Capturas pendientes

Las imágenes de arriba son ilustraciones, no capturas. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la configuración con su estado), `ai-settings.png` (Scaleway Generative APIs elegido en Ajustes → Inteligencia artificial), `chat.png` (un chat que enciende un dispositivo), `widget.png` (el widget de consumo en un panel).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). Scaleway es una marca de Scaleway SAS; los nombres de los modelos pertenecen a sus propietarios. Este proyecto no está afiliado, respaldado ni patrocinado por Scaleway. Gracias a la documentación y al SDK de Gladys, y a la documentación de Scaleway.
