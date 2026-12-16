// Central place for API URL construction. Every request uses this base URL.
export const API_BASE = String(
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export const ENDPOINTS = {
  root: '/',
  health: '/health',
  chatStream: '/api/chat/stream',
  tts: '/tts',
  ttsVoices: '/tts/available_voices',
  stt: '/stt',
  sttLanguages: '/stt/supported_languages',
  knowledgeBaseDocuments: '/api/knowledge-base/documents',
  knowledgeBaseUpload: '/api/knowledge-base/upload',
};

export const apiUrl = (path) => `${API_BASE}${path}`;

export class ApiError extends Error {
  constructor(message, { status = 0, kind = 'http', hint = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.hint = hint;
  }
}

/** Read a FastAPI error body ({detail: string | [{msg}]}) safely. */
export async function readErrorDetail(response) {
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') return body.detail;
    if (Array.isArray(body?.detail)) return body.detail.map((d) => d.msg).filter(Boolean).join('; ');
  } catch {
    /* body was not JSON */
  }
  return `Request failed with status ${response.status}.`;
}

/** Inject the stored JWT into every request automatically. */
function withAuth(options = {}) {
  const token = localStorage.getItem('aether.auth.token');
  if (!token) return options;
  return {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  };
}

/** fetch wrapper that converts network failures into ApiError with a friendly message. */
export async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(apiUrl(path), withAuth(options));
  } catch (err) {
    if (err?.name === 'AbortError') throw new ApiError('Request cancelled.', { kind: 'abort' });
    throw new ApiError('Unable to connect to the backend. Check that the API server is running.', {
      kind: 'network',
      hint: `Expected at ${API_BASE}`,
    });
  }
  if (!response.ok) {
    throw new ApiError(await readErrorDetail(response), { status: response.status });
  }
  return response;
}

export async function getJSON(path, signal) {
  const res = await request(path, { signal });
  return res.json();
}

/** Returns {ok, error?} for GET /health. */
export async function checkHealth() {
  try {
    const data = await getJSON(ENDPOINTS.health);
    return { ok: data?.status === 'ok' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
