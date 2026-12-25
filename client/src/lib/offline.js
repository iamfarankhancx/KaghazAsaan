// Offline / no-key mode: a basic analysis and question answering WITHOUT any AI.
// This keeps the app usable (and the presentation safe) when free API limits are reached.
import { extractDates, extractAmounts, extractDuties, extractParties, splitSentences } from './extract.js';

const STOP = new Set(
  'the a an of to in on for and or is are was be by with this that it as at from what when which who how do does i my me you your kya hai ka ki ke ko se mein main ho kar raha rahi tha thi aur ya'.split(' ')
);

// Roman-Urdu / Urdu question words mapped to English keywords found in documents.
const SYNONYMS = {
  kab: ['date', 'before', 'within', 'deadline', 'due', 'last'], کب: ['date', 'before', 'within', 'deadline', 'due', 'last'],
  tareekh: ['date'], تاریخ: ['date'], akhri: ['last', 'before'], آخری: ['last', 'before'],
  kitna: ['rs', 'amount', 'pkr', 'fee', 'rent'], kitni: ['rs', 'amount', 'pkr', 'fee'], kitne: ['rs', 'amount', 'pkr'],
  کتنا: ['rs', 'amount', 'pkr', 'fee', 'rent'], کتنی: ['rs', 'amount', 'fee'], کتنے: ['rs', 'amount'],
  raqam: ['amount', 'rs'], رقم: ['amount', 'rs'], paise: ['rs', 'amount'], paisay: ['rs', 'amount'],
  jurmana: ['penalty', 'fine', 'surcharge', 'late'], جرمانہ: ['penalty', 'fine', 'surcharge', 'late'],
  kiraya: ['rent'], کرایہ: ['rent'], bijli: ['electricity'], بجلی: ['electricity'],
  kon: ['mr', 'ms', 'mrs', 'between', 'company', 'office'], kaun: ['mr', 'ms', 'mrs', 'between', 'company', 'office'],
  کون: ['mr', 'ms', 'mrs', 'between', 'company', 'office'],
  karna: ['shall', 'must', 'required', 'directed'], کرنا: ['shall', 'must', 'required', 'directed'],
  nahi: ['failing', 'failure', 'default'], نہ: ['failing', 'failure', 'default'],
  penalty: ['penalty', 'fine', 'surcharge'], deadline: ['before', 'within', 'later'],
  pay: ['pay', 'payment', 'paid', 'rs'], much: ['rs', 'amount'],
};

export function tokenize(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
}

/** Return the most relevant sentences of the document for a question (simple keyword retrieval). */
export function retrieve(text, question, k = 2) {
  const sentences = splitSentences(text);
  const q = tokenize(question).flatMap((w) => [w, ...(SYNONYMS[w] || [])]);
  if (!q.length) return [];
  const scored = sentences.map((s, i) => {
    const words = new Set(tokenize(s));
    let score = 0;
    for (const w of q) if (words.has(w) || [...words].some((x) => x.length > 4 && x.startsWith(w) && w.length > 3)) score += 1;
    if (/\d/.test(s) && q.some((w) => ['rs', 'amount', 'date', 'before', 'within'].includes(w))) score += 0.5;
    return { s, i, score };
  });
  return scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, k).sort((a, b) => a.i - b.i).map((x) => x.s);
}

export function offlineAnswer(text, question) {
  const hits = retrieve(text, question);
  const urdu = /[\u0600-\u06FF]/.test(question);
  if (!hits.length) {
    return urdu
      ? 'آف لائن موڈ: اس سوال سے متعلق کوئی جملہ دستاویز میں نہیں ملا۔ مکمل AI جواب کے لیے مفت API key شامل کریں۔'
      : 'Offline mode: I could not find a sentence in the document about this. Add a free API key for full AI answers.';
  }
  const head = urdu ? 'آف لائن موڈ — دستاویز کے متعلقہ حصے:' : 'Offline mode — the most relevant lines in the document:';
  return `${head}\n\n${hits.map((h) => `• ${h}`).join('\n')}`;
}

/** Basic analysis without AI: extractive summary + rule-based key info. */
export function offlineAnalysis(text) {
  const dates = extractDates(text);
  const amounts = extractAmounts(text);
  const duties = extractDuties(text);
  const { names } = extractParties(text);
  const sentences = splitSentences(text);
  const scored = sentences.map((s, i) => {
    let score = 0;
    if (/(Rs\.?|PKR|rupees)/i.test(s)) score += 2;
    if (/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2}/.test(s)) score += 2;
    if (/\b(shall|must|required|directed|failing|penalty|notice|subject)\b/i.test(s)) score += 1;
    if (s.length > 400) score -= 1;
    return { s, i, score };
  });
  const top = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 4).sort((a, b) => a.i - b.i);
  const firstLine = String(text).split('\n').map((l) => l.trim()).find((l) => l.length > 3) || 'Document';
  // short readable snippet around a match (OCR text often has no full stops)
  const snippet = (index, len) => {
    const from = Math.max(0, index - 45);
    const raw = String(text).slice(from, index + len + 55).replace(/\s+/g, ' ').trim();
    return `${from > 0 ? '…' : ''}${raw}…`;
  };
  const deadlines = dates.filter((d) => d.isDeadline);
  return {
    title: firstLine.slice(0, 80),
    documentType: 'Official document (offline analysis)',
    language: /[\u0600-\u06FF]/.test(text) ? 'Urdu' : 'English',
    urgency: deadlines.length ? 'high' : dates.length ? 'medium' : 'low',
    summary_en: top.length ? top.map((x) => x.s).join(' ') : sentences.slice(0, 3).join(' '),
    summary_ur: '',
    keyPoints_en: [
      ...amounts.slice(0, 3).map((a) => `Amount mentioned: ${a.value}`),
      ...deadlines.slice(0, 3).map((d) => `Deadline: ${d.value}`),
    ],
    keyPoints_ur: [],
    actions_en: duties.slice(0, 4),
    actions_ur: [],
    dates: dates.map((d) => ({ label: snippet(d.index, d.value.length), date: d.value, iso: d.iso, isDeadline: d.isDeadline })),
    amounts: amounts.map((a) => ({ label: snippet(a.index, a.value.length), amount: a.value })),
    parties: names.map((n) => ({ name: n, role: '' })),
    duties: duties.slice(0, 8).map((d) => ({ who: '', what: d, deadline: '' })),
    difficultTerms: [],
    offline: true,
  };
}
