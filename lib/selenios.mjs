// Selenios public API client (server side only).
//
// Every call carries the API key, so this module must never run in a browser.
// The comments point at the rule of BEST_PRACTICES.md each choice follows.
import { randomUUID } from 'node:crypto';

const DEFAULT_BASE_URL = 'https://back.selenios.com/api/v1';

/** Timeouts per call. The match reads and scores a CV: the API allows 120 s. */
const TIMEOUTS = { read: 30_000, upload: 30_000, match: 120_000, apply: 60_000 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createSeleniosClient({
  apiKey = process.env.SELENIOS_API_KEY,
  baseUrl = process.env.SELENIOS_API_URL || DEFAULT_BASE_URL,
  /** Called once per HTTP call, without bodies: method, path, status, ms, code. */
  onCall = () => {},
} = {}) {
  if (!apiKey) {
    throw new Error(
      'SELENIOS_API_KEY is not set. Copy .env.example to .env and add a key with jobs.read and applications.write.'
    );
  }
  const base = baseUrl.replace(/\/$/, '');

  /**
   * One call to the API. Resolves with { status, json, headers } for every
   * HTTP answer, errors included, so the caller decides what each one means.
   * A network failure or a timeout comes back as status 0.
   */
  async function request(method, path, { body, headers = {}, timeoutMs = TIMEOUTS.read } = {}) {
    const started = Date.now();
    let status = 0;
    let json = null;
    let responseHeaders = new Headers();
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...headers,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      status = res.status;
      responseHeaders = res.headers;
      const text = await res.text();
      json = text ? JSON.parse(text) : null;
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError';
      json = {
        success: false,
        error: {
          code: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: timedOut ? `No answer within ${timeoutMs / 1000} s` : error.message,
        },
      };
    }
    // Rule 9: log the call, never the answers, the CV or the key.
    onCall({ method, path: path.split('?')[0], status, ms: Date.now() - started, code: json?.error?.code });
    return { status, json, headers: responseHeaders };
  }

  const query = (params) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
    const text = qs.toString();
    return text ? `?${text}` : '';
  };

  return {
    baseUrl: base,

    /** Step 1. Rule 2: cache this on your side; see server.mjs. */
    listJobs: ({ language, content = true } = {}) =>
      request('GET', `/jobs${query({ language, content: content ? 'true' : undefined })}`),

    getJob: (jobId, { language } = {}) =>
      request('GET', `/jobs/${encodeURIComponent(jobId)}${query({ language })}`),

    /** Step 2. Rule 3: read it again for every application, never cache it. */
    getForm: (jobId, { language } = {}) =>
      request('GET', `/jobs/${encodeURIComponent(jobId)}/form${query({ language })}`),

    /**
     * Step 3. Rule 4: ask for an upload URL, then PUT the raw bytes to it with
     * exactly the headers returned and no Authorization header.
     */
    async uploadFile(bytes, { fileName, contentType }) {
      const requested = await request('POST', '/uploads', {
        body: { fileName, ...(contentType && { contentType }) },
        timeoutMs: TIMEOUTS.upload,
      });
      if (requested.status !== 201) return { ok: false, status: requested.status, error: requested.json?.error };

      const { uploadKey, uploadUrl, method, headers, maxSizeBytes } = requested.json.data;
      if (bytes.length > maxSizeBytes) {
        return {
          ok: false,
          status: 413,
          error: { code: 'FILE_TOO_LARGE', message: `The file exceeds ${Math.floor(maxSizeBytes / 1048576)} MB.` },
        };
      }
      const started = Date.now();
      let put;
      try {
        put = await fetch(uploadUrl, { method, headers, body: bytes, signal: AbortSignal.timeout(TIMEOUTS.upload) });
      } catch (error) {
        return { ok: false, status: 0, error: { code: 'NETWORK_ERROR', message: error.message } };
      }
      onCall({ method, path: '(storage upload URL)', status: put.status, ms: Date.now() - started });
      if (!put.ok) {
        // A 403 here means the signature or the URL expired: ask for a new one.
        return { ok: false, status: 502, error: { code: 'UPLOAD_FAILED', message: `Storage answered ${put.status}` } };
      }
      return { ok: true, uploadKey };
    },

    /**
     * Optional step: suggest vacancies for an uploaded CV. Rule 6: a 503 is the
     * model failing, not the CV. Wait Retry-After and retry once; then give up
     * and let the page show the full list.
     */
    async matchJobs(uploadKey, { language } = {}) {
      const body = { uploadKey, ...(language && { language }) };
      const send = () => request('POST', '/jobs/matches', { body, timeoutMs: TIMEOUTS.match });
      const first = await send();
      if (first.status !== 503) return first;
      const waitSeconds = Math.min(Number(first.headers.get('retry-after')) || 30, 60);
      await sleep(waitSeconds * 1000);
      return { ...(await send()), retried: true };
    },

    /**
     * Step 4. Rule 5: one Idempotency-Key per application, reused on every
     * retry of that same application, so a timeout never creates a duplicate.
     * Only 429, 5xx, timeouts and IDEMPOTENCY_IN_PROGRESS are retried.
     */
    async apply(jobId, payload, { idempotencyKey = randomUUID(), maxAttempts = 3 } = {}) {
      const path = `/jobs/${encodeURIComponent(jobId)}/applications`;
      let res;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        res = await request('POST', path, {
          body: payload,
          headers: { 'Idempotency-Key': idempotencyKey },
          timeoutMs: TIMEOUTS.apply,
        });
        const retryable =
          res.status === 0 ||
          res.status === 429 ||
          res.status >= 500 ||
          res.json?.error?.code === 'IDEMPOTENCY_IN_PROGRESS';
        if (!retryable || attempt === maxAttempts) break;
        const waitSeconds =
          Number(res.json?.retryAfterSeconds) || Number(res.headers.get('retry-after')) || 2 ** attempt;
        // A long rate-limit wait belongs in a queue, not in a visitor's request.
        if (waitSeconds > 30) break;
        await sleep(waitSeconds * 1000);
      }
      return { ...res, idempotencyKey, replayed: res.headers.get('idempotent-replayed') === 'true' };
    },

    request,
  };
}
