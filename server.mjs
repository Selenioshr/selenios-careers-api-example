// Example careers site on top of the Selenios public API.
//
// The browser talks only to this server; this server talks to Selenios with
// the API key (rule 1). No dependencies: Node.js 20 or later.
//
//   cp .env.example .env   # add your key
//   npm start              # http://localhost:4600
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createSeleniosClient } from './lib/selenios.mjs';

const PORT = Number(process.env.PORT) || 4600;
const DEBUG = process.env.DEBUG === 'true';
/** The largest CV format the API takes; the API checks the exact limit again. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** The API caches the board for 5 minutes, so refreshing faster gains nothing. */
const JOBS_TTL_MS = 5 * 60 * 1000;

const OBJECT_ID = /^[a-f0-9]{24}$/;
const LANGUAGE = /^[a-z]{2}$/;

/**
 * Rule 11: the languages this site offers, in order (the first is the
 * default). Validated against the organization's languages at start-up.
 */
let siteLanguages = (process.env.SITE_LANGUAGES || 'es,en,pt')
  .split(',')
  .map((code) => code.trim().toLowerCase())
  .filter((code) => LANGUAGE.test(code));
const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{1,255}$/;

const recentCalls = [];
const selenios = createSeleniosClient({
  onCall: (call) => {
    const line = `${call.method} ${call.path} → ${call.status}${call.code ? ` ${call.code}` : ''} (${call.ms} ms)`;
    console.log(line);
    if (DEBUG) {
      recentCalls.unshift({ at: new Date().toISOString(), ...call });
      recentCalls.length = Math.min(recentCalls.length, 100);
    }
  },
});

// ---------------------------------------------------------------------------
// Rule 2: keep the job board on your side. One copy per language, refreshed
// every 5 minutes; when a refresh fails, the last good copy keeps serving.
// ---------------------------------------------------------------------------
const boards = new Map();

async function getBoard(language = '') {
  const cached = boards.get(language);
  if (cached && Date.now() - cached.at < JOBS_TTL_MS) return { ok: true, jobs: cached.jobs };
  const res = await selenios.listJobs({ language: language || undefined });
  if (res.status === 200) {
    boards.set(language, { at: Date.now(), jobs: res.json.data.jobs });
    return { ok: true, jobs: res.json.data.jobs };
  }
  if (cached) return { ok: true, jobs: cached.jobs, stale: true };
  return { ok: false, res };
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
const SECURITY_HEADERS = {
  // The pages load only this server's own files; job descriptions are
  // sanitized in the browser before they are shown (rule 8).
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' https: data:; media-src https:; frame-src https:; " +
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function sendJson(res, status, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** Passes an API error on with its code, so the page can explain it. */
function sendApiError(res, apiResponse) {
  const status = apiResponse.status || 502;
  const error = apiResponse.json?.error ?? { code: 'UPSTREAM_ERROR', message: 'Unexpected answer' };
  sendJson(res, status >= 400 ? status : 502, { error });
}

const badRequest = (res, message) => sendJson(res, 400, { error: { code: 'BAD_REQUEST', message } });

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Payload too large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const text = (await readBody(req, 256 * 1024)).toString('utf8');
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}

const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
};

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const language = url.searchParams.get('language') || '';
  if (language && !LANGUAGE.test(language)) return badRequest(res, 'language must be a two-letter code');
  // The cached routes take only the site's languages: anything else would add
  // a cache entry per value sent.
  const cachedLanguageOk = !language || siteLanguages.includes(language);

  const file = req.method === 'GET' && STATIC_FILES[url.pathname];
  if (file) {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': file[1] });
    res.end(await readFile(new URL(`./public/${file[0]}`, import.meta.url)));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/config') {
    return sendJson(res, 200, { debug: DEBUG, languages: siteLanguages });
  }

  if (req.method === 'GET' && url.pathname === '/api/jobs') {
    if (!cachedLanguageOk) return badRequest(res, 'language is not one of this site\'s languages');
    const board = await getBoard(language);
    if (!board.ok) return sendApiError(res, board.res);
    return sendJson(res, 200, { jobs: board.jobs, stale: Boolean(board.stale) });
  }

  let match = url.pathname.match(/^\/api\/jobs\/([^/]+)$/);
  if (req.method === 'GET' && match) {
    const jobId = match[1];
    if (!OBJECT_ID.test(jobId)) return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such vacancy' } });
    if (!cachedLanguageOk) return badRequest(res, 'language is not one of this site\'s languages');
    // The cached board already has the full text (content=true): no extra call.
    const board = await getBoard(language);
    const cached = board.ok && board.jobs.find((job) => job.id === jobId);
    if (cached) return sendJson(res, 200, { job: cached });
    const r = await selenios.getJob(jobId, { language: language || undefined });
    return r.status === 200 ? sendJson(res, 200, { job: r.json.data }) : sendApiError(res, r);
  }

  match = url.pathname.match(/^\/api\/jobs\/([^/]+)\/form$/);
  if (req.method === 'GET' && match) {
    if (!OBJECT_ID.test(match[1])) return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such vacancy' } });
    const r = await selenios.getForm(match[1], { language: language || undefined });
    return r.status === 200 ? sendJson(res, 200, { form: r.json.data }) : sendApiError(res, r);
  }

  if (req.method === 'POST' && url.pathname === '/api/uploads') {
    // The browser sends the raw file here; this server uploads it (rule 4).
    const fileName = decodeURIComponent(String(req.headers['x-file-name'] || '')).slice(0, 255);
    if (!fileName || !/\.[a-z0-9]{2,5}$/i.test(fileName)) return badRequest(res, 'The file needs a name with an extension');
    const bytes = await readBody(req, MAX_UPLOAD_BYTES);
    if (bytes.length === 0) return badRequest(res, 'The file is empty');
    const contentType = req.headers['content-type'];
    const r = await selenios.uploadFile(bytes, {
      fileName,
      ...(contentType && contentType !== 'application/octet-stream' && { contentType }),
    });
    return r.ok ? sendJson(res, 201, { uploadKey: r.uploadKey }) : sendJson(res, r.status || 502, { error: r.error });
  }

  if (req.method === 'POST' && url.pathname === '/api/matches') {
    const { uploadKey, language: lang } = await readJson(req);
    if (typeof uploadKey !== 'string' || !uploadKey) return badRequest(res, 'uploadKey is required');
    if (lang && !siteLanguages.includes(lang)) return badRequest(res, 'language is not one of this site\'s languages');
    const r = await selenios.matchJobs(uploadKey, { language: lang || undefined });
    return r.status === 200 ? sendJson(res, 200, { matches: r.json.data.matches }) : sendApiError(res, r);
  }

  match = url.pathname.match(/^\/api\/jobs\/([^/]+)\/applications$/);
  if (req.method === 'POST' && match) {
    if (!OBJECT_ID.test(match[1])) return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such vacancy' } });
    const { answers, consent, language: lang, idempotencyKey } = await readJson(req);
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return badRequest(res, 'answers must be an object');
    // The language the form was read in: it can be any of the organization's.
    if (lang !== undefined && !LANGUAGE.test(lang)) return badRequest(res, 'language must be a two-letter code');
    // The page keeps one key per application, so a double click or a retry
    // after a timeout reaches the API as the same application (rule 5).
    const key = typeof idempotencyKey === 'string' && IDEMPOTENCY_KEY.test(idempotencyKey) ? idempotencyKey : randomUUID();
    const r = await selenios.apply(
      match[1],
      { answers, ...(consent && { consent }), ...(lang && { language: lang }) },
      { idempotencyKey: key }
    );
    if (r.status === 200 || r.status === 201) {
      return sendJson(res, r.status, { applicationId: r.json.data.applicationId, updated: r.status === 200 });
    }
    return sendApiError(res, r);
  }

  if (DEBUG && req.method === 'GET' && url.pathname === '/api/debug/calls') {
    return sendJson(res, 200, { calls: recentCalls });
  }

  sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such route' } });
}

/**
 * Keeps only the site languages the organization uses: an unsupported one
 * answers 400 with the valid list. Also warms the board cache.
 */
async function validateSiteLanguages() {
  const valid = [];
  for (const code of siteLanguages) {
    const res = await selenios.listJobs({ language: code });
    if (res.status === 200) {
      boards.set(code, { at: Date.now(), jobs: res.json.data.jobs });
      valid.push(code);
    } else if (res.status === 400) {
      const supported = res.json?.error?.details?.supportedLanguages ?? [];
      console.warn(`SITE_LANGUAGES: "${code}" is not one of the organization's languages (${supported.join(', ')}); skipped.`);
    } else {
      // The API is not answering: keep the language and let the cache retry.
      valid.push(code);
    }
  }
  if (valid.length === 0) throw new Error('None of SITE_LANGUAGES is one of the organization\'s languages.');
  siteLanguages = valid;
}

await validateSiteLanguages();

createServer((req, res) => {
  handle(req, res).catch((error) => {
    if (!error.status) console.error(error);
    sendJson(res, error.status || 500, {
      error: { code: error.status === 413 ? 'FILE_TOO_LARGE' : error.status ? 'BAD_REQUEST' : 'INTERNAL_ERROR', message: error.status ? error.message : 'Unexpected error' },
    });
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Careers site on http://localhost:${PORT} → ${selenios.baseUrl} · languages: ${siteLanguages.join(', ')}${DEBUG ? ' (debug)' : ''}`);
});
