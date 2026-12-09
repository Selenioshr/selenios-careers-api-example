# Mejores prácticas para integrar la API de postulaciones

Estas reglas resumen cómo usar la API pública de Selenios en un sitio de empleos propio. Cada una indica dónde se aplica en este ejemplo. El código las cita por su número («rule 4»).

## 1. La API key vive solo en tu servidor

La key da acceso a tu organización: con ella se leen las vacantes y se crean candidatos.

- Guárdala en una variable de entorno o en un gestor de secretos. Nunca en el código, en el repositorio ni en un archivo que llegue al navegador o a una app móvil.
- El navegador habla solo con tu servidor; tu servidor habla con Selenios.
- Crea la key con un usuario que vea todas las vacantes y pueda agregar candidatos: las postulaciones quedan a su nombre.
- Usa una key por sistema y por entorno, con vencimiento. Si una key se expone, revócala en **Administración → API keys** y crea otra.

En este ejemplo: `lib/selenios.mjs` lee `SELENIOS_API_KEY`; `.env` está en `.gitignore`.

## 2. Guarda el listado de vacantes de tu lado

`GET /jobs` comparte con las demás lecturas un límite de 1.200 llamadas por hora, y la API ya guarda cada respuesta 5 minutos.

- Guarda el listado y actualízalo cada pocos minutos, en lugar de llamar a la API en cada visita.
- Si una actualización falla, sigue mostrando la última copia buena.
- Pide `content=true` si muestras la descripción: así la página de cada vacante no necesita otra llamada.

En este ejemplo: `getBoard()` en `server.mjs`.

## 3. Lee el formulario en cada postulación

El equipo de selección puede cambiar las preguntas o el consentimiento en cualquier momento.

- Llama a `GET /jobs/{jobId}/form` cada vez que alguien abre el formulario. No lo guardes ni lo copies a tu código.
- Arma los campos a partir de `fields`, en ese orden y con sus `label`. Envía el `value` de cada opción, nunca su `label`.
- Si la API responde `CONSENT_TEXT_CHANGED`, vuelve a leer el formulario y pide aceptar el texto nuevo.

En este ejemplo: `renderApply()` en `public/app.js`.

## 4. Sube los archivos con el flujo de dos pasos

Los archivos no viajan en la postulación.

1. Tu servidor pide una URL con `POST /uploads`.
2. Hace `PUT` de los bytes a `uploadUrl`, con exactamente los `headers` devueltos y **sin** el header `Authorization`.
3. Envía el `uploadKey` como respuesta del campo de archivo.

- Sube el archivo desde tu servidor. El navegador le envía el archivo a tu servidor, nunca a Selenios.
- Limita el tamaño antes de subir y trata el `uploadKey` como un valor opaco.
- La URL vence a los 15 minutos: pídela justo antes del `PUT`.

En este ejemplo: `uploadFile()` en `lib/selenios.mjs` y la ruta `POST /api/uploads` de `server.mjs`.

## 5. Una `Idempotency-Key` por postulación

Un timeout no dice si la postulación llegó.

- Genera una clave (un UUID) al abrir el formulario y reutilízala en cada reintento de esa postulación, incluido un doble clic.
- Reintenta solo los errores transitorios: `429`, `5xx`, timeouts e `IDEMPOTENCY_IN_PROGRESS`, con espera creciente.
- Los rechazos (`4xx`) no se reintentan a ciegas: se corrigen.
- Una espera de `429` larga va a una cola, no a la solicitud del visitante.

En este ejemplo: `apply()` en `lib/selenios.mjs`; la página crea la clave en `renderApply()`.

## 6. Las sugerencias con IA tardan: dilo y ten un plan B

`POST /jobs/matches` lee el CV y lo compara con cada vacante publicada. Suele tardar entre 10 y 30 segundos.

- Muestra un estado de carga que avance, con el tiempo estimado.
- Usa un timeout de 120 segundos en tu servidor: es el que espera la API.
- Un `503 SERVICE_UNAVAILABLE` es una falla del modelo, no del CV. Espera `Retry-After` y reintenta una vez con el mismo `uploadKey`.
- Si no hay sugerencias o la búsqueda falla, ofrece el listado completo: nadie debe quedar sin camino.
- La consulta no crea un candidato ni guarda el CV. Puedes decírselo al visitante.

En este ejemplo: `matchJobs()` en `lib/selenios.mjs` y `renderMatch()` en `public/app.js`.

## 7. Reutiliza el CV de las sugerencias, una vez

Las sugerencias solo leen el archivo: el mismo `uploadKey` sirve después como CV de la postulación, dentro del día que dura.

- Guarda el `uploadKey` en la sesión del visitante y úsalo al postular, para que no suba el CV dos veces.
- Cada archivo sirve para **una** postulación. Después de usarlo, descártalo: para una segunda vacante, pide el archivo de nuevo.
- Si la API responde `UPLOAD_INVALID`, el archivo venció o ya se usó: pide que lo suba otra vez.

En este ejemplo: `state.matchedCv` en `public/app.js`.

## 8. Muestra solo lo que la API devuelve, y sanitizado

- La API ya aplica la visibilidad del sitio de empleos: no muestra salario, departamento ni requisitos ocultos si la organización no los publica. No completes esos datos por otra vía.
- La descripción, los beneficios y la descripción de la empresa vienen en HTML. Pásalos por una lista blanca de etiquetas antes de mostrarlos.
- Respeta `direction`: `rtl` se muestra de derecha a izquierda (hebreo, árabe).
- Define una Content Security Policy estricta para tus páginas.

En este ejemplo: `sanitizeHtml()` en `public/app.js` y `SECURITY_HEADERS` en `server.mjs`.

## 9. Registra las llamadas, nunca los datos personales

- Registra método, ruta, estado, duración y `error.code`: alcanza para diagnosticar.
- No registres respuestas del formulario, emails, teléfonos, CVs, `uploadKey` ni la API key.

En este ejemplo: el callback `onCall` en `server.mjs`. Con `DEBUG=true`, la página muestra esas llamadas.

## 10. Valida en la página y explica cada error

- Valida `required` y `requireOneOf` antes de enviar, para dar respuesta inmediata. La API valida de nuevo y es la que decide.
- Traduce cada `error.code` a un mensaje para el visitante. Los `message` de la API están en inglés y son para desarrolladores.
- Marca el campo de cada error de `details.fields` (`answers.<name>`).

En este ejemplo: `ERROR_MESSAGES` y `submit` en `renderApply()`, en `public/app.js`.

## 11. Muestra las vacantes en el idioma del visitante

La API traduce las vacantes, el formulario y el consentimiento: tu sitio solo traduce sus propios textos.

- Define los idiomas de tu sitio (este ejemplo: español, inglés y portugués) y verifica al iniciar que la organización los use: un idioma que no usa responde `400 BAD_REQUEST` con `supportedLanguages`.
- En la primera visita, elige el idioma del navegador si tu sitio lo ofrece; después, respeta la elección del visitante.
- Pide cada llamada con `language`: el listado, la vacante, el formulario y las sugerencias. Envía en la postulación el `language` del formulario que mostraste.
- Guarda una copia del listado por idioma.
- Si una vacante no está traducida, la API la devuelve en su idioma original: compara `language` con el que pediste, avísale al visitante y ofrécele los idiomas de `availableLanguages`.
- Si la vacante trae `applicationLanguages`, solo recibe postulaciones en esos idiomas: muestra el formulario en uno de ellos.
- Respeta `direction` en el contenido de la vacante, y formatea fechas y montos con el idioma del visitante.
- Traduce también los mensajes de error: el visitante los lee en su idioma.

En este ejemplo: `public/i18n.js` tiene los textos del sitio; `SITE_LANGUAGES` y `validateSiteLanguages()` están en `server.mjs`; `renderJob()` y `renderApply()` en `public/app.js`.

## Antes de salir a producción

- [ ] La key está en el servidor, en un secreto del entorno, con `jobs.read` y `applications.write`.
- [ ] `npm run smoke` pasa con la key de producción.
- [ ] Una postulación de prueba (`JOB_ID=<vacante de prueba> SMOKE_EMAIL=<tu email> npm run smoke -- --apply`) aparece en Selenios con su CV, sus respuestas y el origen «Postulación vía API».
- [ ] El sitio funciona en móvil, tablet y escritorio, y en cada idioma de `SITE_LANGUAGES`.
- [ ] Hay un camino al listado completo cuando las sugerencias no devuelven nada o fallan.
