// Careers site front end. It talks only to this site's own server (/api/*),
// which holds the Selenios API key. Plain modules, no build step.

import { isRtl, languageName, nativeLanguageName, preferredLanguage, translate, uiLanguageFor } from './i18n.js';

const view = document.getElementById('view');
const languageSelect = document.getElementById('language');

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  /** The language the visitor reads vacancies in (rule 11). Set on start-up. */
  language: null,
  /** The site's languages, from the server's SITE_LANGUAGES. */
  languages: [],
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

/** The page's own text in the visitor's language (rule 11). */
const t = (key, vars) => translate(state.language, key, vars);
/** Dates and numbers follow the visitor's language too. */
const locale = () => state.language;

const PERIOD_ALIASES = { hourly: 'hour', daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annual: 'year' };
const periodLabel = (period) => {
  const key = `period.${PERIOD_ALIASES[period] || period}`;
  const text = t(key);
  return text === key ? period : text;
};
const modalityLabel = (modality) => (modality ? t(`modality.${modality}`) : '');

/** What a visitor reads for each API error code, never the raw API message (rule 10). */
const messageFor = (error) => {
  const key = `errors.${error?.code}`;
  const text = error?.code ? t(key) : null;
  return typeof text === 'string' && text !== key ? text : t('errors.DEFAULT');
};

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
  return [job.locations?.join(' · '), modalityLabel(job.modalityOfWork), job.department].filter(Boolean).join(' · ');
}

function jobCard(job, { matchPercent } = {}) {
  return `
    <a class="job" href="#/jobs/${esc(job.id)}">
      <div dir="${esc(job.direction || 'auto')}" lang="${esc(job.language || '')}">
        <div class="job-title">${esc(job.title)}</div>
        <div class="job-meta">${esc(jobMeta(job))}</div>
        ${job.language && job.language !== state.language ? `<span class="chip">${esc(t('inLanguage', { language: languageName(job.language, locale()) }))}</span>` : ''}
      </div>
      <div class="job-side">
        ${matchPercent != null ? `<span class="pct">${esc(t('matchPercent', { percent: matchPercent }))}</span>` : ''}
        <span class="btn secondary">${esc(t('viewJob'))}</span>
      </div>
    </a>`;
}

/**
 * Each navigation gets a number. A page that is still loading when the
 * visitor moves on must not paint over the new one.
 */
let currentRender = 0;
const isStale = (renderId) => renderId !== currentRender;

const loading = (text) => `<div class="loading"><span class="spinner"></span><span>${esc(text)}</span></div>`;
const notice = (kind, text) => `<div class="notice ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${text}</div>`;

function setTitle(text) {
  document.title = text ? `${text} · ${t('siteTitle')}` : t('siteTitle');
}

// ---------------------------------------------------------------------------
// Page: job list
// ---------------------------------------------------------------------------
async function renderHome(renderId) {
  setTitle('');
  view.innerHTML = `
    <h1>${esc(t('homeTitle'))}</h1>
    <p class="lede">${esc(t('homeLede'))}</p>
    <section class="card match-cta">
      <div>
        <h2 class="m0">${esc(t('matchCtaTitle'))}</h2>
        <p>${esc(t('matchCtaText'))}</p>
      </div>
      <a class="btn" href="#/match">${esc(t('matchCtaButton'))}</a>
    </section>
    <div class="toolbar">
      <label class="sr-only" for="search">${esc(t('searchPlaceholder'))}</label>
      <input id="search" type="search" placeholder="${esc(t('searchPlaceholder'))}" autocomplete="off">
    </div>
    <div id="jobs" class="jobs">${'<div class="skeleton"></div>'.repeat(4)}</div>`;

  const res = await api(withLanguage('/api/jobs'));
  const list = document.getElementById('jobs');
  if (!list || isStale(renderId)) return;
  if (res.status !== 200) {
    if (res.status === 400 && state.language !== state.languages[0]) {
      // Not one of the site's languages (an old saved choice): use the default.
      setLanguage(state.languages[0]);
      return;
    }
    list.innerHTML = notice('err', esc(t('jobsLoadError')));
    return;
  }
  const draw = (filter = '') => {
    const term = filter.trim().toLocaleLowerCase(locale());
    const jobs = res.jobs.filter((job) => !term || `${job.title} ${job.locations.join(' ')}`.toLocaleLowerCase(locale()).includes(term));
    list.innerHTML = jobs.length
      ? jobs.map((job) => jobCard(job)).join('')
      : `<div class="empty">${esc(res.jobs.length ? t('noSearchResults') : t('noJobs'))}</div>`;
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
      <h2>${esc(t('noMatchesTitle'))}</h2>
      <p>${esc(t('noMatchesText'))}</p>
      <a class="btn" href="#/">${esc(t('viewAllJobs'))}</a></div>`;
  }
  return `
    <h2>${esc(t('matchesTitle'))}</h2>
    <p class="muted">${esc(t('matchesNote'))}</p>
    <div class="jobs">${matches.map((job) => jobCard(job, { matchPercent: job.matchPercent })).join('')}</div>
    <div class="actions"><a class="btn secondary" href="#/">${esc(t('viewAllJobs'))}</a></div>`;
}

function renderMatch() {
  setTitle(t('navMatch'));
  const previous = state.lastMatches && state.matchedCv;
  view.innerHTML = `
    <h1>${esc(t('matchTitle'))}</h1>
    <p class="lede">${esc(t('matchLede'))}</p>
    <form id="match-form" class="card" novalidate>
      <label class="dropzone" id="dropzone">
        <input type="file" id="cv" accept="${CV_ACCEPT}" required>
        <strong>${esc(t('dropTitle'))}</strong>
        <span class="muted small">${esc(t('dropFormats'))}</span>
        <div class="file-picked" id="picked"></div>
      </label>
      <div class="actions">
        <button class="btn" type="submit" id="match-btn" disabled>${esc(t('matchButton'))}</button>
        <span class="muted small" id="match-hint">${esc(t('matchHint'))}</span>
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
    result.innerHTML = loading(t('uploadingCv'));

    const uploaded = await uploadFile(file);
    if (uploaded.status !== 201) {
      result.innerHTML = notice('err', esc(messageFor(uploaded.error)));
      button.disabled = false;
      return;
    }
    // Rule 6: the match takes several seconds. Say so, and show it is alive.
    const tick = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      result.innerHTML = loading(t('analyzing', { seconds }));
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
        (res.error?.code === 'UPLOAD_INVALID' ? '' : `<div class="actions"><a class="btn secondary" href="#/">${esc(t('viewAllJobs'))}</a></div>`);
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
async function renderJob(jobId, renderId) {
  view.innerHTML = loading(t('loadingJob'));
  const res = await api(withLanguage(`/api/jobs/${encodeURIComponent(jobId)}`));
  if (isStale(renderId)) return;
  if (res.status !== 200) {
    view.innerHTML = notice('err', esc(messageFor(res.error))) + `<a class="btn secondary" href="#/">${esc(t('viewAllJobs'))}</a>`;
    return;
  }
  const job = res.job;
  setTitle(job.title);
  const suggested = state.lastMatches?.find((m) => m.id === job.id);
  const salary = job.salaryRange
    ? `${esc(job.salaryRange.currency)} ${job.salaryRange.min.toLocaleString(locale())} – ${job.salaryRange.max.toLocaleString(locale())} ${esc(periodLabel(job.salaryRange.period))}`
    : null;
  const dir = esc(job.direction || 'auto');
  // Rule 11: the API falls back to the original language when a vacancy is
  // not translated. Say so, and offer the site languages it does have.
  const others = (job.availableLanguages || []).filter((code) => code !== job.language && state.languages.includes(code));
  const translationNote =
    job.language && job.language !== state.language
      ? notice(
          'info',
          `${esc(t('notTranslated', { requested: languageName(state.language, locale()), served: languageName(job.language, locale()) }))}${
            others.length
              ? ` ${esc(t('alsoIn'))} ${others.map((code) => `<button type="button" class="linklike" data-lang="${esc(code)}">${esc(nativeLanguageName(code))}</button>`).join(' · ')}`
              : ''
          }`
        )
      : '';

  view.innerHTML = `
    <a href="#/" class="small">${esc(t('backToJobs'))}</a>
    ${translationNote}
    <div class="layout mt12">
      <article class="card" dir="${dir}" lang="${esc(job.language || '')}">
        <h1>${esc(job.title)}</h1>
        <div class="muted">${esc(job.companyName)}</div>
        <div class="chips">
          ${job.locations.map((l) => `<span class="chip">${esc(l)}</span>`).join('')}
          ${job.modalityOfWork ? `<span class="chip">${esc(modalityLabel(job.modalityOfWork))}</span>` : ''}
          ${job.department ? `<span class="chip">${esc(job.department)}</span>` : ''}
          ${salary ? `<span class="chip">${salary}</span>` : ''}
        </div>
        ${job.video?.url ? `<video controls preload="none" src="${esc(job.video.url)}" ${job.video.thumbnailUrl ? `poster="${esc(job.video.thumbnailUrl)}"` : ''}></video>` : ''}
        <div class="rich">${sanitizeHtml(job.description)}</div>
        ${job.requirements?.length ? `<h3>${esc(t('requirements'))}</h3><ul>${job.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${job.benefits ? `<h3>${esc(t('benefits'))}</h3><div class="rich">${sanitizeHtml(job.benefits)}</div>` : ''}
        ${job.companyDescription ? `<h3>${esc(t('aboutCompany'))}</h3><div class="rich">${sanitizeHtml(job.companyDescription)}</div>` : ''}
      </article>
      <aside class="card sticky">
        ${suggested ? `<p><span class="pct">${esc(t('matchPercent', { percent: suggested.matchPercent }))}</span></p>` : ''}
        <p class="small muted mt0">${esc(t('publishedOn', { date: new Date(job.publishedAt).toLocaleDateString(locale(), { dateStyle: 'long' }) }))}</p>
        <a class="btn full" href="#/jobs/${esc(job.id)}/apply">${esc(t('apply'))}</a>
        ${state.matchedCv ? `<p class="small muted">${esc(t('cvReusedShort', { file: state.matchedCv.fileName }))}</p>` : ''}
      </aside>
    </div>`;
  view.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLanguage(b.dataset.lang)));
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
      return `<input type="tel" id="${id}" autocomplete="tel" dir="ltr" placeholder="${esc(t('phonePlaceholder'))}" ${required} ${described}>`;
    case 'url':
      return `<input type="url" id="${id}" placeholder="https://" ${required} ${described}>`;
    case 'date':
      return `<input type="date" id="${id}" ${field.minDate ? `min="${esc(field.minDate)}"` : ''} ${field.maxDate ? `max="${esc(field.maxDate)}"` : ''} ${required} ${described}>`;
    case 'number':
    case 'salary':
      return `<input type="number" inputmode="decimal" step="any" id="${id}" ${required} ${described}>`;
    case 'boolean':
      return `<select id="${id}" ${required} ${described}><option value="">${esc(t('selectOption'))}</option><option value="true">${esc(t('yes'))}</option><option value="false">${esc(t('no'))}</option></select>`;
    case 'select':
      return `<select id="${id}" ${required} ${described}><option value="">${esc(t('selectOption'))}</option>${(field.options || [])
        .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`)
        .join('')}</select>`;
    case 'multiselect':
      return (field.options || [])
        .map((o) => `<label class="choice"><input type="checkbox" name="${id}" value="${esc(o.value)}"> <span>${esc(o.label)}</span></label>`)
        .join('');
    case 'file': {
      const accept = (field.formats || []).map((f) => `.${f.extension}`).join(',');
      const reuse = field.name === 'resumeFile' && state.matchedCv;
      return `${reuse ? `<div class="reused" id="${id}-reused">${esc(t('cvReused', { file: state.matchedCv.fileName }))}</div>` : ''}
        <input type="file" id="${id}" accept="${esc(accept)}" ${described}>`;
    }
    case 'location':
      return `<input type="text" id="${id}" autocomplete="address-level2" placeholder="${esc(t('locationPlaceholder'))}" ${required} ${described}>`;
    default:
      return `<input type="text" id="${id}" ${field.name === 'firstName' ? 'autocomplete="given-name"' : field.name === 'lastName' ? 'autocomplete="family-name"' : ''} ${required} ${described}>`;
  }
}

function fieldHelp(field) {
  const parts = [];
  if (field.description) parts.push(esc(field.description));
  if (field.type === 'salary' && field.salary) {
    parts.push(esc(t('salaryHelp', { currency: field.salary.currency, period: `${periodLabel(field.salary.period)}${field.salary.basis ? `, ${field.salary.basis}` : ''}` })));
  }
  // The recruiter's own help text usually names the formats already.
  if (field.type === 'file' && field.formats?.length && !field.description) {
    const mb = Math.floor(Math.min(...field.formats.map((f) => f.maxSizeBytes)) / 1048576);
    parts.push(esc(t('fileHelp', { formats: field.formats.map((f) => f.extension.toUpperCase()).join(', '), mb })));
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

async function renderApply(jobId, renderId = currentRender) {
  view.innerHTML = loading(t('loadingForm'));
  const jobRes = await api(withLanguage(`/api/jobs/${encodeURIComponent(jobId)}`));
  if (isStale(renderId)) return;
  const job = jobRes.job;
  // Rule 11: a vacancy can take applications only in some languages. Ask for
  // the form in the visitor's language when it is one of them, else in the
  // first one, and say so.
  const accepted = job?.applicationLanguages;
  const formLanguage = accepted?.length && !accepted.includes(state.language) ? accepted[0] : state.language;
  // Rule 3: read the form for every application; the team may change it.
  const formRes = await api(`/api/jobs/${encodeURIComponent(jobId)}/form?language=${encodeURIComponent(formLanguage)}`);
  if (isStale(renderId)) return;
  if (formRes.status !== 200) {
    view.innerHTML = notice('err', esc(messageFor(formRes.error))) + `<a class="btn secondary" href="#/">${esc(t('viewAllJobs'))}</a>`;
    return;
  }
  const form = formRes.form;
  setTitle(job?.title ?? '');
  const formDir = isRtl(form.language) ? 'rtl' : 'ltr';
  const languageNote =
    formLanguage !== state.language
      ? notice('info', esc(t('formLanguageNote', { languages: accepted.map((code) => languageName(code, locale())).join(', '), language: languageName(formLanguage, locale()) })))
      : '';

  view.innerHTML = `
    <a href="#/jobs/${esc(jobId)}" class="small">${esc(t('backToJob'))}</a>
    <div class="card mt12 narrow">
      <h1 dir="${esc(job?.direction || 'auto')}">${esc(t('applyTitle', { title: job?.title ?? t('applyFallbackTitle') }))}</h1>
      <p class="muted">${esc(t('requiredNote')).replace('*', '<span class="req">*</span>')}</p>
      ${languageNote}
      <form id="apply-form" novalidate dir="${formDir}" lang="${esc(form.language || '')}">
        ${renderFormFields(form)}
        ${form.consent
          ? `<div class="field" data-name="consent">
              <label class="choice"><input type="checkbox" id="consent" aria-describedby="consent-error">
                <span class="consent-text">${esc(form.consent.text)}${form.consent.privacyPolicyUrl ? ` <a href="${esc(form.consent.privacyPolicyUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('privacyLink'))}</a>` : ''}</span></label>
              ${form.consent.dataRetention ? `<label class="choice"><input type="checkbox" id="retention"> <span>${esc(form.consent.dataRetention.label)}</span></label>` : ''}
              <div class="field-error" id="consent-error"></div>
            </div>`
          : ''}
        <div id="apply-status"></div>
        <div class="actions"><button class="btn" type="submit" id="apply-btn">${esc(t('submit'))}</button></div>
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
        showFieldError(field.name, t('fieldRequired'));
        firstInvalid ??= field.name;
      }
    }
    for (const group of form.requireOneOf || []) {
      // A group of one required field already says "complete this field".
      if (group.length === 1 && form.fields.find((f) => f.name === group[0])?.required) continue;
      if (group.every((name) => values[name] === undefined)) {
        const labels = group.map((name) => form.fields.find((f) => f.name === name)?.label ?? name);
        showFieldError(group[0], t('requireOneOf', { fields: labels.join(t('or')) }));
        firstInvalid ??= group[0];
      }
    }
    if (form.consent && !document.getElementById('consent').checked) {
      document.getElementById('consent-error').textContent = t('consentRequired');
      firstInvalid ??= 'consent';
    }
    if (firstInvalid) {
      document.querySelector(`.field[data-name="${CSS.escape(firstInvalid)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    button.disabled = true;
    status.innerHTML = loading(t('sending'));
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
          if (!showFieldError(name || form.fields[0].name, t('checkField'))) continue;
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
        if (fileField) showFieldError(fileField.name, t('uploadAgain'));
      }
      if (error.code === 'CONSENT_TEXT_CHANGED') {
        status.innerHTML = notice('warn', esc(messageFor(error)));
        const renderId = currentRender;
        setTimeout(() => !isStale(renderId) && renderApply(jobId, renderId), 2500);
        return;
      }
      status.innerHTML = notice('err', esc(messageFor(error)));
    } finally {
      button.disabled = false;
    }
  });
}

function renderThanks(jobId, updated) {
  const title = updated ? t('thanksUpdatedTitle') : t('thanksTitle');
  setTitle(title);
  view.innerHTML = `
    <div class="card narrow">
      <h1>${esc(title)}</h1>
      <p>${esc(t('thanksText'))}</p>
      <div class="actions">
        <a class="btn" href="#/">${esc(t('moreJobs'))}</a>
        <a class="btn secondary" href="#/jobs/${esc(jobId)}">${esc(t('backToJob').replace(/^←\s*/, ''))}</a>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Router, language and debug panel
// ---------------------------------------------------------------------------
function route() {
  const hash = location.hash || '#/';
  const [path, query] = hash.slice(1).split('?');
  const renderId = ++currentRender;
  let m;
  if (path === '/match') renderMatch();
  else if ((m = path.match(/^\/jobs\/([a-f0-9]{24})\/apply$/))) renderApply(m[1], renderId);
  else if ((m = path.match(/^\/jobs\/([a-f0-9]{24})$/))) renderJob(m[1], renderId);
  else if ((m = path.match(/^\/thanks\/([a-f0-9]{24})$/))) renderThanks(m[1], new URLSearchParams(query).has('updated'));
  else renderHome(renderId);
  window.scrollTo(0, 0);
  view.focus({ preventScroll: true });
}

/** Applies the page's own texts and direction for the current language. */
function applyChrome() {
  const root = document.documentElement;
  root.lang = uiLanguageFor(state.language);
  root.dir = isRtl(root.lang) ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  languageSelect.setAttribute('aria-label', t('languageLabel'));
}

function setLanguage(language, { rerender = true } = {}) {
  state.language = language;
  localStorage.setItem('language', language);
  languageSelect.value = language;
  // Suggestions were written in the previous language: search again.
  state.lastMatches = null;
  applyChrome();
  if (rerender) route();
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

// Start-up: the site's languages come from the server (SITE_LANGUAGES). The
// first visit picks the browser's language when the site offers it; later
// visits keep the visitor's choice.
const cfg = await fetch('/api/config').then((r) => r.json()).catch(() => ({}));
state.languages = cfg.languages?.length ? cfg.languages : ['es'];
languageSelect.replaceChildren(...state.languages.map((code) => new Option(nativeLanguageName(code), code)));
const saved = localStorage.getItem('language');
setLanguage(state.languages.includes(saved) ? saved : preferredLanguage(state.languages), { rerender: false });
languageSelect.addEventListener('change', () => setLanguage(languageSelect.value));
window.addEventListener('hashchange', route);
debugEnabled = Boolean(cfg.debug);
document.getElementById('debug').hidden = !debugEnabled;
refreshDebug();
route();
