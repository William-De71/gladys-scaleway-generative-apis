# Scaleway Generative APIs

## Presentación

Esta integración hace funcionar el asistente de Gladys en **Scaleway Generative APIs**, el servicio de IA de Scaleway: modelos abiertos (Mistral, Qwen, DeepSeek, Gemma…) servidos desde sus centros de datos de París, facturados por token. Una vez elegida en **Ajustes → Inteligencia artificial**, todas las solicitudes de IA de Gladys van a Generative APIs: el chat y los dispositivos que controla, las escenas que crea, la acción de escena «preguntar a la IA» y el resumen semanal. Funciona con o sin cuenta Gladys Plus.

También añade dos disparadores de escena (el asistente falla, el asistente vuelve a responder) y un widget del panel con las solicitudes, los tokens y un **coste estimado en euros** del día y del mes.

Sin relación con Scaleway. Todavía no se ha probado con una clave real: los comentarios son bienvenidos.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Una cuenta de **Scaleway** con un **método de pago**: los límites básicos se aplican en cuanto se registra, y suben una vez verificada la identidad.
- Una **clave de API**: consola de Scaleway → **Security and Identity → API keys** → **Generate an API key**, para un usuario o una aplicación con el conjunto de permisos **GenerativeApisModelAccess** (o ser propietario de la organización). Copie la **clave secreta** (un UUID): solo se muestra una vez; la fecha de caducidad es opcional.
- **Precio**: el primer millón de tokens es gratuito; después, por token, en euros sin impuestos, distinto para cada modelo (por ejemplo Mistral Medium 3.5: 1,50 € por millón de tokens de entrada y 7,50 € por millón de salida; Mistral Small 3.2: 0,15 € y 0,35 €, precios públicos de diciembre de 2026). Un mensaje del chat hace al menos dos solicitudes (enrutador y luego chat). La factura de Scaleway sigue siendo la referencia.
- **Límites**: tokens y solicitudes por minuto para la organización, más los límites y presupuestos opcionales que fije por proyecto en la consola (Generative APIs → pestaña **Rate limit**).
- Lo que sale de su casa: cada mensaje del chat, el historial, las herramientas que ofrece Gladys y sus resultados (el estado de los dispositivos que lee el asistente) y las imágenes del chat van a Scaleway por HTTPS. Scaleway afirma aplicar una política de retención cero, no usarlos nunca para entrenar un modelo y tratarlos en Francia; puede conservar hasta dos semanas una solicitud que provoque un error del servidor, para analizarla. Las respuestas controlan sus dispositivos y crean escenas.

## Configuración

| Campo o botón                             | Predeterminado     | Función                                                                                        |
| ----------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| Clave secreta                             | —                  | Obligatoria. Nunca se vuelve a mostrar ni se registra                                          |
| ID del proyecto (opcional)                | —                  | Vacío: el proyecto predeterminado. Si no, las solicitudes y la factura van a ese proyecto      |
| Modelo del chat                           | Mistral Medium 3.5 | Responde al chat, crea las escenas, redacta el resumen semanal                                 |
| Modelo del enrutador                      | Mistral Small 3.2  | Clasifica cada mensaje antes de la respuesta y debe contestar en menos de 20 segundos          |
| Identificador del otro modelo             | —                  | Solo para «Otro modelo»: el identificador exacto de un modelo de chat (¡llamadas a funciones!) |
| Razonamiento del modelo del chat          | Bajo               | Más razonamiento, mejores escenas, respuestas más lentas que consumen más tokens               |
| Longitud máxima de una respuesta (tokens) | 8192               | Un límite, razonamiento incluido, acotado por cada modelo: solo cuentan los tokens escritos    |
| Probar la conexión                        | —                  | Una respuesta corta de cada modelo con su tiempo y las solicitudes que quedan en este minuto   |

El estado de la pantalla de configuración indica si Scaleway acepta la clave y si los dos modelos son modelos de chat servidos por Generative APIs, sin gastar nada.

## Uso

1. Integraciones → **Scaleway Generative APIs** → Configuración: pegue la clave secreta, conserve los modelos predeterminados y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Scaleway Generative APIs**.
3. Hable con Gladys en el chat: «enciende el salón», «¿qué temperatura hace en el dormitorio?», «crea una escena que cierre las persianas al atardecer».

### Elegir los modelos

- **Mistral Medium 3.5** (predeterminado del chat): el modelo de Mistral AI, multilingüe, llama a herramientas y **lee las imágenes** del chat; el más caro de la lista.
- **Qwen 3.8 27B** y **DeepSeek V4.1 Flash**: capaces con las herramientas, leen imágenes y cuestan menos (los tokens ya vistos se facturan al precio de caché).
- **Qwen 3.5 397B**, **Qwen 3.6 35B** y **Gemma 4 26B**: otros modelos que leen imágenes; **GLM 5.3** no lee imágenes.
- **Mistral Small 3.2** (predeterminado del enrutador): no razona, responde rápido, lee imágenes y llama a herramientas; también un buen modelo de chat para una casa pequeña, por 0,15 € / 0,35 € el millón de tokens.
- **Otro modelo**: cualquier identificador de un modelo de chat de la [lista de modelos compatibles](https://www.scaleway.com/en/docs/generative-apis/model-capabilities/supported-models/) que admita llamadas a funciones, por ejemplo `qwen3-235b-a22b-instruct-2507`. Un modelo de embeddings, OCR o transcripción se rechaza de inmediato. GPT-OSS 120B no se ofrece: en Scaleway no llama a herramientas a través de la API Chat Completions.

En Scaleway, los modelos que razonan lo hacen **por defecto**: la integración envía siempre un nivel, «desactivado» incluido, y el razonamiento se desactiva para el enrutador. Cada modelo recibe el nivel más cercano que admite según el catálogo público de Scaleway (Mistral Medium 3.5 solo tiene «desactivado» y «alto»: «bajo» da «desactivado»); Mistral Small 3.2 nunca razona. Si un modelo rechaza el parámetro, la integración lo envía sin él a partir de entonces.

### Widget del panel

El widget **Consumo IA Scaleway** muestra las solicitudes, los tokens, el coste estimado y los errores del día, el coste estimado del mes, los tokens por día durante 30 días, si Scaleway responde, los modelos, la última solicitud y el último error, y un enlace a la consola. La integración **estima** el coste con los precios públicos de Scaleway, releídos cada 12 horas (en euros sin impuestos, sin el millón de tokens gratuito): la factura sigue siendo la referencia, y las solicitudes hechas fuera de Gladys con la misma clave no están incluidas.

![El widget de consumo: solicitudes, tokens, coste estimado y errores del día, coste estimado del mes, tokens por día, modelos, última solicitud y último error (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-scaleway-generative-apis/main/docs/assets/widgets.es.png)

### Escenas

- **Disparador «Scaleway: el asistente falla»**: una vez por fallo (clave rechazada, límite de solicitudes, solicitud demasiado grande, modelo no disponible, API inaccesible, demasiado lento, error de Scaleway), con el tipo, el mensaje, la solicitud y el modelo.
- **Disparador «Scaleway: el asistente vuelve a responder»**: la primera respuesta tras un fallo, con los minutos de fallo.

Sin acción de escena propia: la acción «preguntar a la IA» de Gladys ya pregunta al modelo elegido aquí. Ejemplos: cuando el asistente falla porque la clave se rechaza, enviar un mensaje de Telegram al administrador; cuando vuelve a responder, decirle cuántos minutos duró el fallo.

## Solución de problemas

- **«Scaleway ha rechazado la clave secreta»**: la clave es errónea, ha caducado o se ha revocado, su usuario o su aplicación no tiene el conjunto de permisos GenerativeApisModelAccess, o el ID de proyecto no es uno de sus proyectos.
- **«Se ha alcanzado el límite de Generative APIs»**: espere un minuto; añada un método de pago o verifique su identidad para tener límites más altos, o suba el límite del proyecto en la consola.
- **«… no está disponible en Generative APIs - Serverless»**: el identificador es erróneo o el modelo se ha retirado.
- **«… ha llegado al final de su vida útil en Scaleway»**: sus solicitudes ya van a un modelo sucesor; elija un modelo más reciente.
- **«cannot read images»**: elija Mistral Medium 3.5 como modelo del chat.
- **«The answer was cut at max_tokens»**: aumente la longitud máxima de una respuesta.
- Registros: Ajustes → Sistema, los registros de la integración. No comparta nunca su clave secreta.
