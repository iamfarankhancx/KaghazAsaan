// localStorage helpers: document history + analysis cache (saves free API quota).
const HISTORY_KEY = 'kaghazasaan.history.v1';
const CACHE_KEY = 'kaghazasaan.cache.v1';
const SETTINGS_KEY = 'kaghazasaan.settings.v1';
const MAX_HISTORY = 15;
const MAX_CACHE = 25;

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota full - not fatal
  }
}

/** Small fast string hash (cyrb53) used as cache key. */
export function hashText(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export const cache = {
  get(text) {
    return read(CACHE_KEY, {})[hashText(text.trim())] || null;
  },
  set(text, value) {
    const all = read(CACHE_KEY, {});
    all[hashText(text.trim())] = { ...value, savedAt: Date.now() };
    const keys = Object.keys(all).sort((a, b) => all[b].savedAt - all[a].savedAt);
    for (const k of keys.slice(MAX_CACHE)) delete all[k];
    write(CACHE_KEY, all);
  },
};

export const history = {
  list() {
    return read(HISTORY_KEY, []);
  },
  save(doc) {
    const list = read(HISTORY_KEY, []).filter((d) => d.id !== doc.id);
    list.unshift({ ...doc, text: doc.text.slice(0, 60000), previews: (doc.previews || []).slice(0, 1), updatedAt: Date.now() });
    let trimmed = list.slice(0, MAX_HISTORY);
    // if storage is full, drop previews and older documents
    while (!write(HISTORY_KEY, trimmed) && trimmed.length) {
      trimmed = trimmed.map((d) => ({ ...d, previews: [] })).slice(0, trimmed.length - 1);
    }
    return trimmed;
  },
  remove(id) {
    const list = read(HISTORY_KEY, []).filter((d) => d.id !== id);
    write(HISTORY_KEY, list);
    return list;
  },
  clear() {
    write(HISTORY_KEY, []);
    return [];
  },
};

export const settings = {
  get() {
    return { demoMode: false, ocrLang: 'both', ocrEngine: 'tesseract', ...read(SETTINGS_KEY, {}) };
  },
  set(s) {
    write(SETTINGS_KEY, s);
  },
};
