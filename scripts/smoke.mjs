// End-to-end check of your key and of the API contract this site relies on.
//
//   npm run smoke                          # reads, upload and suggestions: creates nothing
//   JOB_ID=<id> SMOKE_EMAIL=<you@company.com> npm run smoke -- --apply
//                                          # also applies to that vacancy (creates a candidate)
//
// Exit code 1 when any check fails.
import { randomUUID } from 'node:crypto';
import { createSeleniosClient } from '../lib/selenios.mjs';
import { buildSamplePdf, SAMPLE_CV_LINES } from './sample-cv.mjs';

const APPLY = process.argv.includes('--apply');
if (APPLY && (!process.env.JOB_ID || !process.env.SMOKE_EMAIL)) {
  // The API only accepts emails that can receive mail, and sends the
  // candidate a confirmation: use an address you read.
  console.error('--apply creates a real application: set JOB_ID to a test vacancy and SMOKE_EMAIL to your own email.');
  process.exit(1);
}
const KNOWN_TYPES = new Set(['text', 'email', 'phone', 'url', 'date', 'number', 'boolean', 'select', 'multiselect', 'file', 'location', 'salary']);
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
};
const info = (text) => console.log(`  · ${text}`);

const api = createSeleniosClient();
console.log(`API: ${api.baseUrl}\n`);

// --- Step 1: jobs -----------------------------------------------------------
const jobs = await api.listJobs();
if (!check('GET /jobs responde 200', jobs.status === 200, `${jobs.status} ${jobs.json?.error?.code ?? ''}`)) {
  console.log(JSON.stringify(jobs.json, null, 2));
  process.exit(1);
}
const list = jobs.json.data.jobs;
check('GET /jobs trae al menos una vacante', list.length > 0, `${list.length} vacantes`);
check(
  'Cada vacante trae id, title y applyUrl',
  list.every((j) => j.id && j.title && j.applyUrl)
);
check('GET /jobs manda Cache-Control', Boolean(jobs.headers.get('cache-control')), jobs.headers.get('cache-control') ?? '');

const badLanguage = await api.listJobs({ language: 'zz' });
check(
  'GET /jobs?language=zz responde 400 con supportedLanguages',
  badLanguage.status === 400 && Array.isArray(badLanguage.json?.error?.details?.supportedLanguages),
  `${badLanguage.status} ${badLanguage.json?.error?.code ?? ''} ${JSON.stringify(badLanguage.json?.error?.details?.supportedLanguages ?? '')}`
);

if (list.length === 0) process.exit(1);
const target = process.env.JOB_ID ? list.find((j) => j.id === process.env.JOB_ID) : list[0];
if (!check('La vacante de prueba está publicada', Boolean(target), process.env.JOB_ID ?? '')) process.exit(1);
info(`Vacante de prueba: ${target.title} (${target.id})`);

const one = await api.getJob(target.id);
check('GET /jobs/{jobId} responde 200', one.status === 200, `${one.status}`);
const missing = await api.getJob('000000000000000000000000');
check('GET /jobs/{id inexistente} responde 404', missing.status === 404, `${missing.status}`);

// --- Step 2: form -----------------------------------------------------------
const formRes = await api.getForm(target.id);
check('GET /jobs/{jobId}/form responde 200', formRes.status === 200, `${formRes.status} ${formRes.json?.error?.code ?? ''}`);
const form = formRes.json?.data;
if (!form) process.exit(1);
const unknown = form.fields.filter((f) => !KNOWN_TYPES.has(f.type));
check('Todos los tipos de campo están en la guía', unknown.length === 0, unknown.map((f) => `${f.name}:${f.type}`).join(', '));
info(`Campos: ${form.fields.map((f) => `${f.name}${f.required ? '*' : ''}:${f.type}`).join(', ')}`);
info(`requireOneOf: ${JSON.stringify(form.requireOneOf)} · consentimiento: ${form.consent ? 'sí' : 'no'}`);
const resumeField = form.fields.find((f) => f.name === 'resumeFile');
check('El formulario tiene resumeFile con formats', Boolean(resumeField?.formats?.length), resumeField ? resumeField.formats.map((f) => f.extension).join(', ') : 'sin campo CV');

// --- Step 3: upload ---------------------------------------------------------
const cv = buildSamplePdf(SAMPLE_CV_LINES);
const uploaded = await api.uploadFile(cv, { fileName: 'cv-prueba.pdf', contentType: 'application/pdf' });
check('POST /uploads + PUT suben el CV', uploaded.ok, uploaded.ok ? '' : `${uploaded.status} ${JSON.stringify(uploaded.error ?? '')}`);
if (!uploaded.ok) process.exit(1);

// --- Optional step: matches -------------------------------------------------
const started = Date.now();
const matches = await api.matchJobs(uploaded.uploadKey);
const seconds = ((Date.now() - started) / 1000).toFixed(1);
check('POST /jobs/matches responde 200', matches.status === 200, `${matches.status} ${matches.json?.error?.code ?? ''} en ${seconds} s${matches.retried ? ' (reintentó un 503)' : ''}`);
if (matches.status === 200) {
  const suggested = matches.json.data.matches;
  info(`${suggested.length} sugerencias: ${suggested.map((m) => `${m.title} ${m.matchPercent}%`).join(' · ') || '(ninguna)'}`);
  check('Hasta 3 sugerencias', suggested.length <= 3);
  check(
    'Las sugerencias son vacantes de GET /jobs',
    suggested.every((m) => list.some((j) => j.id === m.id))
  );
  check(
    'Sin campos internos (reasons, assessment, jobDescription)',
    suggested.every((m) => !('reasons' in m) && !('assessment' in m) && !('jobDescription' in m))
  );
  check('matchPercent entre 0 y 100', suggested.every((m) => Number.isInteger(m.matchPercent) && m.matchPercent >= 0 && m.matchPercent <= 100));
}

const noKey = await api.request('POST', '/jobs/matches', { body: {} });
check('Sin uploadKey responde 400 VALIDATION_FAILED', noKey.status === 400 && noKey.json?.error?.code === 'VALIDATION_FAILED', `${noKey.status} ${noKey.json?.error?.code ?? ''}`);
const foreign = await api.request('POST', '/jobs/matches', { body: { uploadKey: 'temp-api-uploads/000000000000000000000000/x.pdf' } });
check('Un uploadKey ajeno responde 400 UPLOAD_INVALID', foreign.status === 400 && foreign.json?.error?.code === 'UPLOAD_INVALID', `${foreign.status} ${foreign.json?.error?.code ?? ''}`);
const matchLanguage = await api.request('POST', '/jobs/matches', { body: { uploadKey: uploaded.uploadKey, language: 'zz' } });
check(
  'Un idioma no habilitado responde 400 BAD_REQUEST con supportedLanguages',
  matchLanguage.status === 400 && matchLanguage.json?.error?.code === 'BAD_REQUEST' && Array.isArray(matchLanguage.json?.error?.details?.supportedLanguages),
  `${matchLanguage.status} ${matchLanguage.json?.error?.code ?? ''}`
);

// --- Step 4: apply (opt-in) -------------------------------------------------
if (!APPLY) {
  console.log('\n(Sin --apply: no se envió ninguna postulación.)');
} else {
  const stamp = Date.now();
  const answerFor = async (f) => {
    switch (f.name) {
      case 'firstName': return 'Lucía';
      case 'lastName': return `Prueba API ${stamp}`;
      case 'email': return process.env.SMOKE_EMAIL;
      case 'phoneNumber': return '+5491155550000';
      case 'resumeFile': return uploaded.uploadKey; // the same upload the match read
      case 'linkedinUrl': return undefined; // a LinkedIn URL triggers a paid scrape
    }
    if (!f.required) return undefined;
    switch (f.type) {
      case 'text': return 'Respuesta de prueba';
      case 'email': return process.env.SMOKE_EMAIL;
      case 'phone': return '+5491155550000';
      case 'url': return 'https://example.com';
      case 'date': return f.maxDate && f.maxDate < '1995-05-21' ? f.maxDate : f.minDate && f.minDate > '1995-05-21' ? f.minDate : '1995-05-21';
      case 'number': return 3;
      case 'boolean': return true;
      case 'select': return f.options?.[0]?.value;
      case 'multiselect': return f.options?.[0] ? [f.options[0].value] : [];
      case 'location': return { displayName: 'Palermo, CABA', city: 'Buenos Aires', country: 'Argentina', countryCode: 'AR' };
      case 'salary': return { amount: 1000000, currency: f.salary?.currency, period: f.salary?.period };
      case 'file': {
        const up = await api.uploadFile(ONE_PIXEL_PNG, { fileName: 'foto.png', contentType: 'image/png' });
        return up.ok ? up.uploadKey : undefined;
      }
      default: return 'Respuesta de prueba';
    }
  };
  const answers = {};
  for (const f of form.fields) {
    const value = await answerFor(f);
    if (value !== undefined) answers[f.name] = value;
  }
  const payload = { answers, language: form.language };
  if (form.consent) {
    payload.consent = { accepted: true, text: form.consent.text };
    if (form.consent.dataRetention) payload.consent.dataRetention = { granted: true, label: form.consent.dataRetention.label };
  }

  const key = randomUUID();
  const applied = await api.apply(target.id, payload, { idempotencyKey: key });
  // 201 the first time; 200 when SMOKE_EMAIL already applied to this vacancy
  // (the API updates that application).
  const ok = applied.status === 201 || applied.status === 200;
  check('POST /jobs/{jobId}/applications responde 201 (o 200 si ese email ya se postuló)', ok, `${applied.status} ${applied.json?.error?.code ?? ''}`);
  if (!ok) console.log(JSON.stringify(applied.json?.error, null, 2));
  if (ok) {
    info(`applicationId ${applied.json.data.applicationId} · candidateId ${applied.json.data.candidateId}`);
    const replay = await api.apply(target.id, payload, { idempotencyKey: key });
    check(
      'Reenviar con la misma Idempotency-Key devuelve la primera respuesta',
      replay.status === applied.status && replay.replayed && replay.json?.data?.applicationId === applied.json.data.applicationId,
      `${replay.status} replayed=${replay.replayed}`
    );
    const conflict = await api.apply(target.id, { ...payload, language: payload.language === 'es' ? 'en' : 'es' }, { idempotencyKey: key });
    check('La misma key con otro cuerpo responde IDEMPOTENCY_CONFLICT', conflict.json?.error?.code === 'IDEMPOTENCY_CONFLICT', `${conflict.status} ${conflict.json?.error?.code ?? ''}`);
    const reused = await api.request('POST', '/jobs/matches', { body: { uploadKey: uploaded.uploadKey } });
    info(`Matches con el CV ya usado en una postulación: ${reused.status} ${reused.json?.error?.code ?? ''}`);
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificaciones OK`);
process.exit(failed.length ? 1 : 0);
