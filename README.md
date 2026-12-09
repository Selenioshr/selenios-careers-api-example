# Sitio de empleos de ejemplo con la API de Selenios

Un sitio de empleos completo, sin dependencias, que usa la API pública de Selenios para:

1. **Listar las vacantes publicadas** de tu organización, con su descripción.
2. **Sugerir vacantes para un CV** con el AI Match de Selenios.
3. **Recibir postulaciones** con el formulario de cada vacante, y reutilizar el CV de las sugerencias.

Todo en español, inglés y portugués: las vacantes, el formulario y el consentimiento llegan traducidos desde la API, y el sitio traduce sus propios textos y mensajes de error.

Cada postulación pasa por el mismo proceso que una del sitio de empleos de Selenios y queda con el origen «Postulación vía API».

> Es un ejemplo de referencia: muestra cómo usar la API, no es un producto. Las decisiones de diseño están explicadas en [BEST_PRACTICES.md](BEST_PRACTICES.md).

## Requisitos

- Node.js 20 o superior.
- Una API key de Selenios con los permisos **Vacantes publicadas (lectura)** (`jobs.read`) y **Postulaciones (escritura)** (`applications.write`). Se crea en Selenios, en **Administración → API keys**.

## Cómo usarlo

```bash
git clone <este repositorio>
cd selenios-careers-api-example
cp .env.example .env      # agrega tu API key en .env
npm start                 # http://localhost:4600
```

`.env` está en `.gitignore`: la key nunca se sube al repositorio.

### Variables

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `SELENIOS_API_KEY` | Sí | La API key, empieza con `selk_`. |
| `SELENIOS_API_URL` | No | Por defecto, `https://back.selenios.com/api/v1`. |
| `SITE_LANGUAGES` | No | Idiomas del sitio, separados por comas; el primero es el predeterminado. Por defecto, `es,en,pt`. Al iniciar, se descartan los que tu organización no usa. |
| `PORT` | No | Por defecto, `4600`. |
| `DEBUG` | No | `true` muestra en la página cada llamada a Selenios (sin datos personales ni la key). |

## Probar la integración

```bash
npm run smoke
```

Verifica la key y cada paso del flujo: listado, formulario, subida del CV, sugerencias y los errores documentados. No crea nada en tu organización.

Para probar también una postulación, elige una vacante de prueba:

```bash
JOB_ID=<id de la vacante> SMOKE_EMAIL=tu@empresa.com npm run smoke -- --apply
```

Usa tu propio email: la API solo acepta direcciones que pueden recibir correo, y el candidato recibe la confirmación. Si vuelves a correr la prueba con el mismo email, la API actualiza esa postulación en lugar de crear otra.

Crea un candidato ficticio en esa vacante, con el flujo completo (puntaje, notificaciones y correo de confirmación), y comprueba que un reintento con la misma `Idempotency-Key` no duplique la postulación.

## Estructura

```
server.mjs            Servidor HTTP: guarda la key, cachea las vacantes y expone /api/* al navegador
lib/selenios.mjs      Cliente de la API de Selenios (solo del lado del servidor)
public/               El sitio: index.html, app.js, i18n.js (textos es/en/pt) y styles.css, sin build
scripts/smoke.mjs     Prueba de punta a punta
scripts/sample-cv.mjs CV ficticio en PDF para las pruebas
```

## Llamadas a la API que usa

| Llamada | Permiso | Para qué |
| --- | --- | --- |
| `GET /jobs?content=true` | `jobs.read` | Listado de vacantes, guardado 5 minutos en el servidor |
| `GET /jobs/{jobId}` | `jobs.read` | Una vacante, si no está en el listado guardado |
| `GET /jobs/{jobId}/form` | `jobs.read` | El formulario, en cada postulación |
| `POST /uploads` + `PUT` | `applications.write` | Subir el CV u otros archivos |
| `POST /jobs/matches` | `applications.write` | Sugerencias para un CV |
| `POST /jobs/{jobId}/applications` | `applications.write` | Enviar la postulación |

La documentación completa de la API está en Selenios, en **Administración → API keys → Cómo conectar un sistema**.

## Seguridad

Si encuentras una vulnerabilidad, repórtala de forma privada como se indica en [SECURITY.md](SECURITY.md). No abras un issue público.

## Licencia

MIT. Ver [LICENSE](LICENSE).
