// AI provider layer: Google Gemini (primary) and Groq (fallback).
// Both have FREE tiers. Keys are read from process.env (server/.env) and never sent to the browser.

export class AIError extends Error {
  constructor(message, status = 500, code = 'AI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export function configuredProviders(env = process.env) {
  const list = [];
  const pref = (env.AI_PROVIDER || 'auto').toLowerCase();
  const gemini = Boolean(env.GEMINI_API_KEY);
  const groq = Boolean(env.GROQ_API_KEY);
  if (pref === 'groq') {
    if (groq) list.push('groq');
    if (gemini) list.push('gemini');
  } else {
    if (gemini) list.push('gemini');
    if (groq) list.push('groq');
  }
  return list;
}

function mapHttpError(provider, status, bodyText) {
  if (status === 429) {
    return new AIError(
      `${provider} free-tier limit reached. Please wait a minute or switch on Demo mode.`,
      429,
      'RATE_LIMIT'
    );
  }
  if (status === 400 && /API key|API_KEY/i.test(bodyText)) {
    return new AIError(`${provider} API key is invalid. Check server/.env`, 401, 'BAD_KEY');
  }
  if (status === 401 || status === 403) {
    return new AIError(`${provider} API key is invalid or not allowed. Check server/.env`, 401, 'BAD_KEY');
  }
  if (status === 404) {
    return new AIError(`${provider} model not found or retired. Set a current model name in server/.env (see the README).`, 502, 'BAD_MODEL');
  }
  if (status === 503) {
    return new AIError(`${provider} is busy right now (high demand). Please try again in a minute.`, 503, 'BUSY');
  }
  return new AIError(`${provider} request failed (HTTP ${status}).`, 502, 'UPSTREAM');
}

/**
 * messages: [{ role: 'user' | 'assistant', content: string }]
 * images:   optional [{ mimeType, data(base64) }] attached to the last user message (Gemini only)
 */
async function callGemini({ system, messages, json, images }, env, fetchImpl) {
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const contents = messages.map((m, i) => {
    const parts = [{ text: m.content }];
    if (images && i === messages.length - 1) {
      for (const img of images) parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
  const body = {
    contents,
    generationConfig: { temperature: 0.2, ...(json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const res = await fetchImpl(`${env.GEMINI_BASE_URL || GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  if (!res.ok) throw mapHttpError('Gemini', res.status, raw);
  const data = JSON.parse(raw);
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) throw new AIError('Gemini returned an empty answer (the content may have been blocked).', 502, 'EMPTY');
  return { text, provider: 'gemini', model };
}

async function callGroq({ system, messages, json, images }, env, fetchImpl) {
  if (images?.length) throw new AIError('Image reading needs Gemini.', 400, 'NO_VISION');
  const model = env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const body = {
    model,
    temperature: 0.2,
    messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages],
    ...(json ? { response_format: { type: 'json_object' } } : {}),
  };
  const res = await fetchImpl(env.GROQ_BASE_URL || GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  if (!res.ok) throw mapHttpError('Groq', res.status, raw);
  const data = JSON.parse(raw);
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) throw new AIError('Groq returned an empty answer.', 502, 'EMPTY');
  return { text, provider: 'groq', model };
}

const CALLERS = { gemini: callGemini, groq: callGroq };

/** Try each configured provider in order; return the first success. */
export async function generate(request, { env = process.env, fetchImpl = fetch } = {}) {
  let providers = configuredProviders(env);
  if (request.images?.length) providers = providers.filter((p) => p === 'gemini');
  if (!providers.length) {
    throw new AIError(
      request.images?.length
        ? 'AI image reading needs a free GEMINI_API_KEY in server/.env.'
        : 'No AI key configured. Add a free GEMINI_API_KEY or GROQ_API_KEY in server/.env, or use Demo mode.',
      503,
      'NO_KEY'
    );
  }
  const errors = [];
  for (const p of providers) {
    // one quick retry when the provider is only temporarily busy (HTTP 503)
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await CALLERS[p](request, env, fetchImpl);
      } catch (err) {
        const e = err instanceof AIError ? err : new AIError(`${p}: ${err.message}`, 502, 'NETWORK');
        if (e.code === 'BUSY' && attempt === 0) {
          await new Promise((r) => setTimeout(r, Number(env.AI_RETRY_MS ?? 1500)));
          continue;
        }
        errors.push(e);
        break;
      }
    }
  }
  // Report the main provider's error (the real cause); mention the backup only as a note.
  const [main, ...rest] = errors;
  if (rest.length) main.message += ` (Backup also failed: ${rest.map((e) => e.message).join(' ')})`;
  throw main;
}

/** Parse JSON even if the model wrapped it in ```json fences. */
export function parseJsonLoose(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new AIError('AI did not return valid JSON. Please try again.', 502, 'BAD_JSON');
  }
}

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (v == null ? '' : String(v));

// Small models sometimes slip a Hindi (Devanagari) or Bengali word into Urdu text.
const FOREIGN_SCRIPT = /[\u0900-\u0DFF]/;
const urduFields = (a) => [a.summary_ur, ...a.keyPoints_ur, ...a.actions_ur, ...a.keyFacts.map((f) => f.label_ur), ...a.difficultTerms.map((t) => t.meaning_ur)];
/** True if any Urdu field of a normalised analysis contains letters of another Indic script. */
export function hasForeignScript(a) {
  return urduFields(a).some((t) => FOREIGN_SCRIPT.test(t));
}
/** The wrong words, e.g. ["گورমেন্ট"], so we can tell the model exactly what to fix. */
export function foreignWords(a) {
  const words = urduFields(a).join(' ').split(/\s+/).filter((w) => FOREIGN_SCRIPT.test(w));
  return [...new Set(words)].slice(0, 8);
}

// Last resort when the model keeps writing a word in Hindi/Bengali letters: spell it with Urdu letters.
// Bengali, Gurmukhi and Gujarati letters sit at the same place as Devanagari, 0x80 / 0x100 / 0x180 further on.
const DEVA = {
  'अ': 'ا', 'आ': 'آ', 'इ': 'ا', 'ई': 'ای', 'उ': 'ا', 'ऊ': 'او', 'ए': 'ای', 'ऐ': 'اے', 'ओ': 'او', 'औ': 'او', 'ऋ': 'ر',
  'क': 'ک', 'ख': 'کھ', 'ग': 'گ', 'घ': 'گھ', 'ङ': 'ن', 'च': 'چ', 'छ': 'چھ', 'ज': 'ج', 'झ': 'جھ', 'ञ': 'ن',
  'ट': 'ٹ', 'ठ': 'ٹھ', 'ड': 'ڈ', 'ढ': 'ڈھ', 'ण': 'ن', 'त': 'ت', 'थ': 'تھ', 'द': 'د', 'ध': 'دھ', 'न': 'ن',
  'प': 'پ', 'फ': 'ف', 'ब': 'ب', 'भ': 'بھ', 'म': 'م', 'य': 'ی', 'र': 'ر', 'ल': 'ل', 'ळ': 'ل', 'व': 'و',
  'श': 'ش', 'ष': 'ش', 'स': 'س', 'ह': 'ہ', 'क़': 'ق', 'ख़': 'خ', 'ग़': 'غ', 'ज़': 'ز', 'फ़': 'ف', 'ड़': 'ڑ', 'ढ़': 'ڑھ', 'य़': 'ی',
  'ा': 'ا', 'ि': '', 'ी': 'ی', 'ु': '', 'ू': 'و', 'ृ': 'ر', 'े': 'ے', 'ै': 'ے', 'ो': 'و', 'ौ': 'و', 'ॉ': 'ا', 'ॅ': 'ے',
  'ं': 'ں', 'ँ': 'ں', 'ः': 'ہ', '्': '', '़': '', '।': '۔',
};
const toDeva = (ch) => {
  const c = ch.codePointAt(0);
  return c >= 0x0980 && c < 0x0b00 ? String.fromCodePoint(0x0900 + ((c - 0x0900) % 0x80)) : ch;
};
function urduSpelling(word) {
  const deva = [...word].map(toDeva).join('').normalize('NFC');
  let out = '';
  for (const ch of deva) {
    const c = ch.codePointAt(0);
    if (c >= 0x0966 && c <= 0x096f) out += String(c - 0x0966); // Devanagari digits
    else if (c >= 0x0900 && c <= 0x0dff) out += DEVA[ch] ?? DEVA[ch.normalize('NFD')[0]] ?? '';
    else out += ch;
  }
  // inside a word Urdu writes ی / ن, at the end ے / ں
  return out.replace(/ے(?=[\u0600-\u06FF])/g, 'ی').replace(/ں(?=[\u0600-\u06FF])/g, 'ن');
}
/** Replace every word written in Hindi/Bengali letters with its Urdu-letter spelling. */
export function toUrduScript(text) {
  return String(text ?? '').replace(/\S+/g, (w) => (FOREIGN_SCRIPT.test(w) ? urduSpelling(w) : w));
}
/** Same for every Urdu field of a normalised analysis. */
export function fixForeignScript(a) {
  const fix = toUrduScript;
  return {
    ...a,
    summary_ur: fix(a.summary_ur),
    keyPoints_ur: a.keyPoints_ur.map(fix),
    actions_ur: a.actions_ur.map(fix),
    keyFacts: a.keyFacts.map((f) => ({ ...f, label_ur: fix(f.label_ur) })),
    difficultTerms: a.difficultTerms.map((t) => ({ ...t, meaning_ur: fix(t.meaning_ur) })),
  };
}

/** Make sure every field the UI expects exists, whatever the model returned. */
export function normalizeAnalysis(a = {}) {
  const urgency = ['low', 'medium', 'high'].includes(str(a.urgency).toLowerCase())
    ? str(a.urgency).toLowerCase()
    : 'medium';
  return {
    title: str(a.title) || 'Untitled document',
    documentType: str(a.documentType) || 'Official document',
    language: str(a.language) || 'English',
    urgency,
    keyFacts: arr(a.keyFacts)
      .map((f) => ({ label_en: str(f?.label_en || f?.label), label_ur: str(f?.label_ur), value: str(f?.value) }))
      .filter((f) => f.value && (f.label_en || f.label_ur))
      .slice(0, 12),
    summary_en: str(a.summary_en),
    summary_ur: str(a.summary_ur),
    keyPoints_en: arr(a.keyPoints_en).map(str),
    keyPoints_ur: arr(a.keyPoints_ur).map(str),
    actions_en: arr(a.actions_en).map(str),
    actions_ur: arr(a.actions_ur).map(str),
    dates: arr(a.dates).map((d) => ({
      label: str(d.label),
      date: str(d.date),
      iso: /^\d{4}-\d{2}-\d{2}$/.test(str(d.iso)) ? str(d.iso) : '',
      isDeadline: Boolean(d.isDeadline),
    })),
    amounts: arr(a.amounts).map((m) => ({ label: str(m.label), amount: str(m.amount) })),
    parties: arr(a.parties).map((p) => ({ name: str(p.name), role: str(p.role) })),
    duties: arr(a.duties).map((d) => ({ who: str(d.who), what: str(d.what), deadline: str(d.deadline) })),
    difficultTerms: arr(a.difficultTerms).map((t) => ({
      term: str(t.term),
      meaning_en: str(t.meaning_en),
      meaning_ur: str(t.meaning_ur),
    })),
  };
}
