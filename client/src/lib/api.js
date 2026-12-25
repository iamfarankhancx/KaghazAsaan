// Thin client for the KaghazAsaan Express API (proxied by Vite at /api).
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { body, method = body ? 'POST' : 'GET', timeout = 60000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e.name === 'AbortError') throw new ApiError('The AI took too long to answer. Please try again.', 408, 'TIMEOUT');
    throw new ApiError('Cannot reach the KaghazAsaan server. Is "npm run dev" running?', 0, 'OFFLINE');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => request('/health', { timeout: 5000 }),
  analyze: (text) => request('/analyze', { body: { text } }),
  chat: (text, question, history) => request('/chat', { body: { text, question, history } }),
  ocr: (mimeType, data) => request('/ocr', { body: { mimeType, data }, timeout: 90000 }),
};
