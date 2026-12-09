// Careers site front end. It talks only to this site's own server (/api/*),
// which holds the Selenios API key. Plain modules, no build step.

const view = document.getElementById('view');
const languageSelect = document.getElementById('language');

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  language: localStorage.getItem('language') || 'es',
  lastMatches: null,
  /** The CV uploaded for suggestions: one upload, one application (rule 7). */
  get matchedCv() {
    try {
      return JSON.parse(sessionStorage.getItem('matchedCv') || 'null');
    } catch {
      return null;
    }
  },
  set matchedCv(value) {
    if (value) sessionStorage.setItem('matchedCv', JSON.stringify(value));
    else sessionStorage.removeItem('matchedCv');
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const MODALITY = { 'on-site': 'Presencial', remote: 'Remoto', hybrid: 'Híbrido' };
const PERIOD = { hour: 'por hora', hourly: 'por hora', day: 'por día', daily: 'por día', week: 'por semana', weekly: 'por semana', month: 'por mes', monthly: 'por mes', year: 'por año', yearly: 'por año', annual: 'por año' };
const periodLabel = (period) => PERIOD[period] || period;

/** What a visitor reads for each API error code. Never the raw API message. */
const ERROR_MESSAGES = {
  UPLOAD_INVALID: 'No pudimos leer el archivo. Sube tu CV en PDF o Word con texto seleccionable, o una foto nítida.',
  FILE_TOO_LARGE: 'El archivo supera el tamaño permitido. Sube un archivo más liviano.',
  SERVICE_UNAVAILABLE: 'No pudimos analizar tu CV en este momento. Intenta nuevamente en unos minutos o explora todas las vacantes.',
  RATE_LIMITED: 'Estamos recibiendo muchas solicitudes. Intenta nuevamente en unos minutos.',
  VALIDATION_FAILED: 'Revisa los campos marcados.',
  CONSENT_REQUIRED: 'Para postularte, acepta la política de privacidad.',
  CONSENT_TEXT_CHANGED: 'La política de privacidad se actualizó. Léela y acéptala nuevamente para continuar.',
  ALREADY_APPLIED: 'Ya tienes una postulación en curso para esta vacante.',
  IDENTITY_CONFLICT: 'El email y el perfil de LinkedIn corresponden a personas distintas. Revisa ambos datos.',
  JOB_CLOSED: 'Esta vacante ya no recibe postulaciones.',
  NOT_FOUND: 'Esta vacante ya no está publicada.',
  TIMEOUT: 'La solicitud tardó demasiado. Verifica tu conexión e intenta nuevamente.',
};
const DEFAULT_ERROR = 'No pudimos completar la solicitud. Verifica tu conexión e intenta nuevamente.';
const messageFor = (error) => ERROR_MESSAGES[error?.code] || DEFAULT_ERROR;

async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    return { status: 0, error: { code: 'NETWORK_ERROR' } };
  }
  const body = await res.json().catch(() => ({}));
  refreshDebug();
  return { status: res.status, ...body };
}

const withLanguage = (path) => `${path}${path.includes('?') ? '&' : '?'}language=${encodeURIComponent(state.language)}`;

/**
 * Rule 8: job descriptions are HTML written in Selenios. Keep only the tags a
 * description needs and drop every attribute but safe links.
 */
const ALLOWED_TAGS = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'H2', 'H3', 'H4', 'A', 'BLOCKQUOTE', 'SPAN', 'DIV']);
function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const clean = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE || !ALLOWED_TAGS.has(child.tagName)) {
        if (child.nodeType === Node.ELEMENT_NODE && !['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT'].includes(child.tagName)) {
          clean(child);
          child.replaceWith(...child.childNodes);
        } else {
          child.remove();
        }
        continue;
      }
      const href = child.tagName === 'A' ? child.getAttribute('href') : null;
      for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
      if (href && /^https?:\/\//i.test(href)) {
        child.setAttribute('href', href);
        child.setAttribute('target', '_blank');
        child.setAttribute('rel', 'noopener noreferrer');
      }
      clean(child);
    }
  };
  clean(doc.body);
  return doc.body.innerHTML;
}

function jobMeta(job) {
  return [job.locations?.join(' · '), MODALITY[job.modalityOfWork], job.department].filter(Boolean).join(' · ');
}

function jobCard(job, { matchPercent } = {}) {
  return `
    <a class="job" href="#/jobs/${esc(job.id)}">
      <div>
        <div class="job-title" dir="${esc(job.direction || 'auto')}">${esc(job.title)}</div>
        <div class="job-meta">${esc(jobMeta(job))}</div>
      </div>
      <div class="job-side">
        ${matchPercent != null ? `<span class="pct">${matchPercent}% de coincidencia</span>` : ''}
        <span class="btn secondary">Ver vacante</span>
      </div>
    </a>`;
}

const loading = (text) => `<div class="loading"><span class="spinner"></span><span>${esc(text)}</span></div>`;
const notice = (kind, text) => `<div class="notice ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${text}</div>`;

function setTitle(text) {
  document.title = text ? `${text} · Trabaja con nosotros` : 'Trabaja con nosotros';
}

// ---------------------------------------------------------------------------
// Page: job list
// ---------------------------------------------------------------------------
async function renderHome() {
  setTitle('');
  view.innerHTML = `
    <h1>Vacantes abiertas</h1>
    <p class="lede">Conoce las posiciones disponibles y postúlate en pocos minutos.</p>
    <section class="card match-cta">
      <div>
        <h2 class="m0">Encuentra las vacantes para tu perfil</h2>
        <p>Sube tu CV y te sugerimos las posiciones que mejor coinciden con tu experiencia.</p>
      </div>
      <a class="btn" href="#/match">Subir mi CV</a>
    </section>
    <div class="toolbar">
      <label class="sr-only" for="search">Buscar por puesto o ubicación</label>
      <input id="search" type="search" placeholder="Buscar por puesto o ubicación" autocomplete="off">
    </div>
    <div id="jobs" class="jobs">${'<div class="skeleton"></div>'.repeat(4)}</div>`;

  const res = await api(withLanguage('/api/jobs'));
  const list = document.getElementById('jobs');
  if (!list) return;
  if (res.status !== 200) {
    if (res.error?.code === 'BAD_REQUEST' && res.error?.details?.supportedLanguages) {
      // The organization does not publish in this language: fall back.
      setLanguage(res.error.details.supportedLanguages[0]);
      return;
    }
    list.innerHTML = notice('err', 'No pudimos cargar las vacantes. Intenta nuevamente en unos minutos.');
    return;
  }
  const draw = (filter = '') => {
    const term = filter.trim().toLowerCase();
    const jobs = res.jobs.filter((job) => !term || `${job.title} ${job.locations.join(' ')}`.toLowerCase().includes(term));
    list.innerHTML = jobs.length
      ? jobs.map((job) => jobCard(job)).join('')
      : `<div class="empty">${res.jobs.length ? 'Ninguna vacante coincide con tu búsqueda.' : 'No hay vacantes abiertas en este momento.'}</div>`;
  };
  draw();
  document.getElementById('search').addEventListener('input', (ev) => draw(ev.target.value));
}

// ---------------------------------------------------------------------------
// Page: AI matching
// ---------------------------------------------------------------------------
const CV_ACCEPT = '.pdf,.doc,.docx,.rtf,.txt,.jpg,.jpeg,.png';

async function uploadFile(file) {
  return api('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
    body: file,
  });
}

function renderMatches(matches) {
  if (!matches.length) {
    return `<div class="card empty">
      <h2>No encontramos vacantes que coincidan lo suficiente con tu perfil</h2>
      <p>Puede haber otras posiciones de tu interés entre todas las vacantes abiertas.</p>
      <a class="btn" href="#/">Ver todas las vacantes</a></div>`;
  }
  return `
    <h2>Vacantes sugeridas para tu perfil</h2>
    <p class="muted">Ordenadas de mayor a menor coincidencia. Al postularte, usaremos el CV que acabas de subir.</p>
    <div class="jobs">${matches.map((job) => jobCard(job, { matchPercent: job.matchPercent })).join('')}</div>
    <div class="actions"><a class="btn secondary" href="#/">Ver todas las vacantes</a></div>`;
}

function renderMatch() {
  setTitle('Encuentra tu vacante');
  const previous = state.lastMatches && state.matchedCv;
  view.innerHTML = `
    <h1>Encuentra las vacantes para tu perfil</h1>
    <p class="lede">Sube tu CV y analizaremos tu experiencia para sugerirte las posiciones abiertas que mejor coinciden.
      No se crea ninguna postulación hasta que decidas postularte.</p>
    <form id="match-form" class="card" novalidate>
      <label class="dropzone" id="dropzone">
        <input type="file" id="cv" accept="${CV_ACCEPT}" required>
        <strong>Arrastra tu CV aquí o haz clic para elegirlo</strong>
        <span class="muted small">PDF, Word, texto o una foto nítida.</span>
        <div class="file-picked" id="picked"></div>
      </label>
      <div class="actions">
        <button class="btn" type="submit" id="match-btn" disabled>Buscar vacantes</button>
        <span class="muted small" id="match-hint">Elige un archivo para continuar.</span>
      </div>
    </form>
    <div id="match-result">${previous ? renderMatches(state.lastMatches) : ''}</div>`;

  const input = document.getElementById('cv');
  const button = document.getElementById('match-btn');
  const dropzone = document.getElementById('dropzone');
  const pick = (file) => {
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    document.getElementById('picked').textContent = file.name;
    document.getElementById('match-hint').textContent = '';
    button.disabled = false;
  };
  input.addEventListener('change', () => pick(input.files[0]));
  dropzone.addEventListener('dragover', (ev) => { ev.preventDefault(); dropzone.classList.add('dragging'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));
  dropzone.addEventListener('drop', (ev) => { ev.preventDefault(); dropzone.classList.remove('dragging'); pick(ev.dataTransfer.files[0]); });

  document.getElementById('match-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const file = input.files[0];
    if (!file) return;
    const result = document.getElementById('match-result');
    button.disabled = true;
    const started = Date.now();
    result.innerHTML = loading('Subiendo tu CV…');

    const uploaded = await uploadFile(file);
    if (uploaded.status !== 201) {
      result.innerHTML = notice('err', esc(messageFor(uploaded.error)));
      button.disabled = false;
      return;
    }
    // Rule 6: the match takes several seconds. Say so, and show it is alive.
    const tick = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      result.innerHTML = loading(`Analizando tu experiencia. Puede tardar hasta 30 segundos (${seconds} s).`);
    }, 1000);
    const res = await api('/api/matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uploadKey: uploaded.uploadKey, language: state.language }),
    });
    clearInterval(tick);
    button.disabled = false;

    if (res.status !== 200) {
      // A CV that could not be read asks for another file; any other failure
      // still leaves the full list one click away.
      result.innerHTML =
        notice('err', esc(messageFor(res.error))) +
        (res.error?.code === 'UPLOAD_INVALID' ? '' : '<div class="actions"><a class="btn secondary" href="#/">Ver todas las vacantes</a></div>');
      return;
    }
    state.matchedCv = { uploadKey: uploaded.uploadKey, fileName: file.name };
    state.lastMatches = res.matches;
    result.innerHTML = renderMatches(res.matches);
  });
}

// ---------------------------------------------------------------------------
// Page: vacancy
// ---------------------------------------------------------------------------
async function renderJob(jobId) {
  view.innerHTML = loading('Cargando la vacante…');
  const res = await api(withLanguage(`/api/jobs/${encodeURIComponent(jobId)}`));
  if (res.status !== 200) {
    view.innerHTML = notice('err', esc(messageFor(res.error))) + '<a class="btn secondary" href="#/">Ver todas las vacantes</a>';
    return;
  }
  const job = res.job;
  setTitle(job.title);
  const suggested = state.lastMatches?.find((m) => m.id === job.id);
  const salary = job.salaryRange
    ? `${esc(job.salaryRange.currency)} ${job.salaryRange.min.toLocaleString('es')} – ${job.salaryRange.max.toLocaleString('es')} ${esc(periodLabel(job.salaryRange.period))}`
    : null;
  const dir = esc(job.direction || 'auto');

  view.innerHTML = `
    <a href="#/" class="small">← Todas las vacantes</a>
    <div class="layout mt12">
      <article class="card" dir="${dir}" lang="${esc(job.language || '')}">
        <h1>${esc(job.title)}</h1>
        <div class="muted">${esc(job.companyName)}</div>
        <div class="chips">
          ${job.locations.map((l) => `<span class="chip">${esc(l)}</span>`).join('')}
          ${MODALITY[job.modalityOfWork] ? `<span class="chip">${MODALITY[job.modalityOfWork]}</span>` : ''}
          ${job.department ? `<span class="chip">${esc(job.department)}</span>` : ''}
          ${salary ? `<span class="chip">${salary}</span>` : ''}
        </div>
        ${job.video?.url ? `<video controls preload="none" src="${esc(job.video.url)}" ${job.video.thumbnailUrl ? `poster="${esc(job.video.thumbnailUrl)}"` : ''}></video>` : ''}
        <div class="rich">${sanitizeHtml(job.description)}</div>
        ${job.requirements?.length ? `<h3>Requisitos</h3><ul>${job.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${job.benefits ? `<h3>Beneficios</h3><div class="rich">${sanitizeHtml(job.benefits)}</div>` : ''}
        ${job.companyDescription ? `<h3>Sobre la empresa</h3><div class="rich">${sanitizeHtml(job.companyDescription)}</div>` : ''}
      </article>
      <aside class="card sticky">
        ${suggested ? `<p><span class="pct">${suggested.matchPercent}% de coincidencia</span></p>` : ''}
        <p class="small muted mt0">Publicada el ${new Date(job.publishedAt).toLocaleDateString('es')}</p>
        <a class="btn full" href="#/jobs/${esc(job.id)}/apply">Postularme</a>
        ${state.matchedCv ? `<p class="small muted">Usaremos el CV que subiste: ${esc(state.matchedCv.fileName)}.</p>` : ''}
      </aside>
    </div>`;
}

// ---------------------------------------------------------------------------
// Page: application form
// ---------------------------------------------------------------------------
function inputFor(field) {
  const id = `f-${field.name}`;
  const required = field.required ? 'required aria-required="true"' : '';
  const described = `aria-describedby="${id}-error"`;
  switch (field.type) {
    case 'email':
      return `<input type="email" id="${id}" autocomplete="email" ${required} ${described}>`;
    case 'phone':
      return `<input type="tel" id="${id}" autocomplete="tel" placeholder="+54 9 11 1234 5678" ${required} ${described}>`;
    case 'url':
      return `<input type="url" id="${id}" placeholder="https://" ${required} ${described}>`;
    case 'date':
      return `<input type="date" id="${id}" ${field.minDate ? `min="${esc(field.minDate)}"` : ''} ${field.maxDate ? `max="${esc(field.maxDate)}"` : ''} ${required} ${described}>`;
    case 'number':
    case 'salary':
      return `<input type="number" inputmode="decimal" step="any" id="${id}" ${required} ${described}>`;
    case 'boolean':
      return `<select id="${id}" ${required} ${described}><option value="">Selecciona una opción</option><option value="true">Sí</option><option value="false">No</option></select>`;
    case 'select':
      return `<select id="${id}" ${required} ${described}><option value="">Selecciona una opción</option>${(field.options || [])
        .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`)
        .join('')}</select>`;
    case 'multiselect':
      return (field.options || [])
        .map((o) => `<label class="choice"><input type="checkbox" name="${id}" value="${esc(o.value)}"> <span>${esc(o.label)}</span></label>`)
        .join('');
    case 'file': {
      const accept = (field.formats || []).map((f) => `.${f.extension}`).join(',');
      const reuse = field.name === 'resumeFile' && state.matchedCv;
      return `${reuse ? `<div class="reused" id="${id}-reused">Usaremos el CV que subiste: <strong>${esc(state.matchedCv.fileName)}</strong>. Si prefieres otro archivo, elígelo aquí.</div>` : ''}
        <input type="file" id="${id}" accept="${esc(accept)}" ${described}>`;
    }
    case 'location':
      return `<input type="text" id="${id}" autocomplete="address-level2" placeholder="Barrio y ciudad" ${required} ${described}>`;
    default:
      return `<input type="text" id="${id}" ${field.name === 'firstName' ? 'autocomplete="given-name"' : field.name === 'lastName' ? 'autocomplete="family-name"' : ''} ${required} ${described}>`;
  }
}

function fieldHelp(field) {
  const parts = [];
  if (field.description) parts.push(esc(field.description));
  if (field.type === 'salary' && field.salary) {
    parts.push(`Monto en ${esc(field.salary.currency)}, ${esc(periodLabel(field.salary.period))}${field.salary.basis ? `, ${esc(field.salary.basis)}` : ''}.`);
  }
  // The recruiter's own help text usually names the formats already.
  if (field.type === 'file' && field.formats?.length && !field.description) {
    const mb = Math.floor(Math.min(...field.formats.map((f) => f.maxSizeBytes)) / 1048576);
    parts.push(`Formatos: ${field.formats.map((f) => esc(f.extension.toUpperCase())).join(', ')}. Hasta ${mb} MB.`);
  }
  return parts.length ? `<div class="help">${parts.join(' ')}</div>` : '';
}

function renderFormFields(form) {
  return form.fields
    .map((field) => {
      const isGroup = field.type === 'multiselect';
      const label = `${esc(field.label)}${field.required ? '<span class="req" aria-hidden="true">*</span>' : ''}`;
      return `<div class="field" data-name="${esc(field.name)}">
        ${isGroup ? `<span class="label">${label}</span>` : `<label for="f-${esc(field.name)}">${label}</label>`}
        ${fieldHelp(field)}
        ${inputFor(field)}
        <div class="field-error" id="f-${esc(field.name)}-error"></div>
      </div>`;
    })
    .join('');
}

function readAnswer(field) {
  const el = document.getElementById(`f-${field.name}`);
  if (field.type === 'multiselect') {
    const values = [...document.querySelectorAll(`input[name="f-${CSS.escape(field.name)}"]:checked`)].map((c) => c.value);
    return values.length ? values : undefined;
  }
  if (field.type === 'file') return el.files[0] || undefined;
  const value = el.value.trim();
  if (value === '') return undefined;
  switch (field.type) {
    case 'number':
      return Number(value);
    case 'boolean':
      return value === 'true';
    case 'location':
      return { displayName: value };
    case 'salary':
      return { amount: Number(value), currency: field.salary?.currency, period: field.salary?.period };
    default:
      return value;
  }
}

function showFieldError(name, message) {
  const box = document.querySelector(`.field[data-name="${CSS.escape(name)}"]`);
  if (!box) return false;
  box.classList.add('invalid');
  box.querySelector('.field-error').textContent = message;
  return true;
}

function clearErrors() {
  document.querySelectorAll('.field.invalid').forEach((f) => f.classList.remove('invalid'));
  document.querySelectorAll('.field-error').forEach((e) => (e.textContent = ''));
}

async function renderApply(jobId) {
  view.innerHTML = loading('Cargando el formulario…');
  // Rule 3: read the form for every application; the team may change it.
  const [jobRes, formRes] = await Promise.all([
    api(withLanguage(`/api/jobs/${encodeURIComponent(jobId)}`)),
    api(withLanguage(`/api/jobs/${encodeURIComponent(jobId)}/form`)),
  ]);
  if (formRes.status !== 200) {
    view.innerHTML = notice('err', esc(messageFor(formRes.error))) + '<a class="btn secondary" href="#/">Ver todas las vacantes</a>';
    return;
  }
  const form = formRes.form;
  const job = jobRes.job;
  setTitle(`Postulación · ${job?.title ?? ''}`);

  view.innerHTML = `
    <a href="#/jobs/${esc(jobId)}" class="small">← Volver a la vacante</a>
    <div class="card mt12 narrow">
      <h1>Postúlate a ${esc(job?.title ?? 'esta vacante')}</h1>
      <p class="muted">Los campos marcados con <span class="req">*</span> son obligatorios.</p>
      <form id="apply-form" novalidate>
        ${renderFormFields(form)}
        ${form.consent
          ? `<div class="field" data-name="consent">
              <label class="choice"><input type="checkbox" id="consent" aria-describedby="consent-error">
                <span class="consent-text">${esc(form.consent.text)}${form.consent.privacyPolicyUrl ? ` <a href="${esc(form.consent.privacyPolicyUrl)}" target="_blank" rel="noopener noreferrer">Ver la política de privacidad</a>` : ''}</span></label>
              ${form.consent.dataRetention ? `<label class="choice"><input type="checkbox" id="retention"> <span>${esc(form.consent.dataRetention.label)}</span></label>` : ''}
              <div class="field-error" id="consent-error"></div>
            </div>`
          : ''}
        <div id="apply-status"></div>
        <div class="actions"><button class="btn" type="submit" id="apply-btn">Enviar postulación</button></div>
      </form>
    </div>`;

  // One Idempotency-Key per application on this page: a double click or a
  // retry is the same application (rule 5). Files already uploaded in this
  // attempt are not uploaded again (rule 7).
  const idempotencyKey = crypto.randomUUID();
  const uploadedFiles = new Map();

  document.getElementById('apply-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    clearErrors();
    const status = document.getElementById('apply-status');
    const button = document.getElementById('apply-btn');
    status.innerHTML = '';

    // Validate on the page first; the API validates again (rule 10).
    const values = {};
    let firstInvalid = null;
    for (const field of form.fields) {
      let value = readAnswer(field);
      if (field.type === 'file' && !value && field.name === 'resumeFile' && state.matchedCv) value = { reuse: true };
      values[field.name] = value;
      if (field.required && value === undefined) {
        showFieldError(field.name, 'Completa este campo.');
        firstInvalid ??= field.name;
      }
    }
    for (const group of form.requireOneOf || []) {
      if (group.every((name) => values[name] === undefined)) {
        const labels = group.map((name) => form.fields.find((f) => f.name === name)?.label ?? name);
        showFieldError(group[0], `Completa al menos uno de estos campos: ${labels.join(' o ')}.`);
        firstInvalid ??= group[0];
      }
    }
    if (form.consent && !document.getElementById('consent').checked) {
      document.getElementById('consent-error').textContent = 'Para postularte, acepta la política de privacidad.';
      firstInvalid ??= 'consent';
    }
    if (firstInvalid) {
      document.querySelector(`.field[data-name="${CSS.escape(firstInvalid)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    button.disabled = true;
    status.innerHTML = loading('Enviando tu postulación…');
    try {
      const answers = {};
      for (const field of form.fields) {
        const value = values[field.name];
        if (value === undefined) continue;
        if (field.type !== 'file') {
          answers[field.name] = value;
          continue;
        }
        if (value.reuse) {
          answers[field.name] = state.matchedCv.uploadKey;
          continue;
        }
        if (!uploadedFiles.has(field.name)) {
          const up = await uploadFile(value);
          if (up.status !== 201) {
            showFieldError(field.name, messageFor(up.error));
            status.innerHTML = '';
            return;
          }
          uploadedFiles.set(field.name, up.uploadKey);
        }
        answers[field.name] = uploadedFiles.get(field.name);
      }

      const payload = { answers, language: form.language, idempotencyKey };
      if (form.consent) {
        payload.consent = { accepted: true, text: form.consent.text };
        if (form.consent.dataRetention) {
          payload.consent.dataRetention = { granted: document.getElementById('retention').checked, label: form.consent.dataRetention.label };
        }
      }
      const res = await api(`/api/jobs/${encodeURIComponent(jobId)}/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.status === 200 || res.status === 201) {
        if (answers.resumeFile && answers.resumeFile === state.matchedCv?.uploadKey) state.matchedCv = null;
        location.hash = `#/thanks/${encodeURIComponent(jobId)}${res.updated ? '?updated=1' : ''}`;
        return;
      }

      const error = res.error || {};
      if (error.code === 'VALIDATION_FAILED' && error.details?.fields) {
        for (const item of error.details.fields) {
          const name = item.field.replace(/^answers\.?/, '');
          // The API writes field messages in English for developers: show ours.
          if (!showFieldError(name || form.fields[0].name, 'Revisa este dato.')) continue;
        }
      }
      if (error.code === 'UPLOAD_INVALID') {
        // The file is gone or was already used: ask for it again.
        uploadedFiles.clear();
        if (state.matchedCv) {
          state.matchedCv = null;
          document.getElementById('f-resumeFile-reused')?.remove();
        }
        const fileField = form.fields.find((f) => f.type === 'file' && values[f.name] !== undefined);
        if (fileField) showFieldError(fileField.name, 'Sube el archivo nuevamente.');
      }
      if (error.code === 'CONSENT_TEXT_CHANGED') {
        status.innerHTML = notice('warn', esc(messageFor(error)));
        setTimeout(() => renderApply(jobId), 2500);
        return;
      }
      status.innerHTML = notice('err', esc(messageFor(error)));
    } finally {
      button.disabled = false;
    }
  });
}

function renderThanks(jobId, updated) {
  setTitle('Postulación enviada');
  view.innerHTML = `
    <div class="card narrow">
      <h1>${updated ? 'Actualizamos tu postulación' : 'Recibimos tu postulación'}</h1>
      <p>Te enviamos un correo de confirmación. El equipo de selección revisará tu perfil y te contactará si avanzas en el proceso.</p>
      <div class="actions">
        <a class="btn" href="#/">Ver más vacantes</a>
        <a class="btn secondary" href="#/jobs/${esc(jobId)}">Volver a la vacante</a>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Router, language and debug panel
// ---------------------------------------------------------------------------
function route() {
  const hash = location.hash || '#/';
  const [path, query] = hash.slice(1).split('?');
  let m;
  if (path === '/' || path === '') renderHome();
  else if (path === '/match') renderMatch();
  else if ((m = path.match(/^\/jobs\/([a-f0-9]{24})\/apply$/))) renderApply(m[1]);
  else if ((m = path.match(/^\/jobs\/([a-f0-9]{24})$/))) renderJob(m[1]);
  else if ((m = path.match(/^\/thanks\/([a-f0-9]{24})$/))) renderThanks(m[1], new URLSearchParams(query).has('updated'));
  else renderHome();
  window.scrollTo(0, 0);
  view.focus({ preventScroll: true });
}

function setLanguage(language) {
  state.language = language;
  localStorage.setItem('language', language);
  if (![...languageSelect.options].some((o) => o.value === language)) {
    languageSelect.add(new Option(language.toUpperCase(), language));
  }
  languageSelect.value = language;
  document.documentElement.lang = language;
  state.lastMatches = null;
  route();
}

let debugEnabled = false;
async function refreshDebug() {
  if (!debugEnabled) return;
  const res = await fetch('/api/debug/calls').then((r) => r.json()).catch(() => null);
  if (!res) return;
  document.getElementById('debug-rows').innerHTML = res.calls
    .slice(0, 30)
    .map(
      (c) => `<tr><td>${esc(c.at.slice(11, 19))}</td><td>${esc(c.method)}</td><td>${esc(c.path)}</td>
        <td class="s${String(c.status)[0]}">${c.status}${c.code ? ` ${esc(c.code)}` : ''}</td><td>${c.ms} ms</td></tr>`
    )
    .join('');
}

languageSelect.value = state.language;
languageSelect.addEventListener('change', () => setLanguage(languageSelect.value));
window.addEventListener('hashchange', route);
fetch('/api/config')
  .then((r) => r.json())
  .then((cfg) => {
    debugEnabled = Boolean(cfg.debug);
    document.getElementById('debug').hidden = !debugEnabled;
    refreshDebug();
  })
  .catch(() => {});
route();
