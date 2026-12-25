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

// question words -> which key facts answer them
const ASKS = [
  [/\b(kab|when|date|tareekh|tarikh|din|day|last)\b|کب|تاریخ|دن/i, /date|deadline/i],
  [/\b(kahan|kahaan|where|jagah|centre|center|venue|address)\b|کہاں|جگہ/i, /centre|venue/i],
  [/\b(waqt|time|timing|baje|kitne baje)\b|وقت|بجے/i, /time/i],
  [/\b(kitna|kitni|kitne|how much|amount|raqam|paise|paisay|fee|fees|bill|jurmana|fine|pay)\b|کتنا|کتنی|کتنے|رقم|جرمانہ/i, /amount|fine/i],
  [/\b(roll)\b|رول/i, /roll/i],
  [/\b(reference|consumer|challan)\b|ریفرنس|کنزیومر/i, /reference/i],
];

/** Shorten a long OCR "sentence" to the part around the first matching word. */
function around(sentence, words) {
  if (sentence.length <= 220) return sentence;
  const low = sentence.toLowerCase();
  const at = words.map((w) => low.indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const from = Math.max(0, at - 80);
  return `${from > 0 ? '…' : ''}${sentence.slice(from, at + 140).trim()}…`;
}

export function offlineAnswer(text, question) {
  const urdu = /[\u0600-\u06FF]/.test(question);
  const facts = findKeyFacts(text);
  const wanted = ASKS.filter(([q]) => q.test(question)).map(([, f]) => f);
  const useful = facts.filter((f) => wanted.some((w) => w.test(f.label_en)));
  const words = tokenize(question).flatMap((w) => [w, ...(SYNONYMS[w] || [])]);
  const hits = retrieve(text, question).map((h) => around(h, words));
  if (useful.length) {
    const head = urdu
      ? `آف لائن موڈ — دستاویز کے مطابق: ${useful.map((f) => `${f.label_ur}: ${f.value}`).join('، ')}`
      : `Offline mode — from the document: ${useful.map((f) => `${f.label_en}: ${f.value}`).join('; ')}`;
    return hits.length ? `${head}\n\n${hits.map((h) => `• ${h}`).join('\n')}` : head;
  }
  if (!hits.length) {
    return urdu
      ? 'آف لائن موڈ: اس سوال سے متعلق کوئی جملہ دستاویز میں نہیں ملا۔ مکمل AI جواب کے لیے مفت API key شامل کریں۔'
      : 'Offline mode: I could not find a sentence in the document about this. Add a free API key for full AI answers.';
  }
  const head = urdu ? 'آف لائن موڈ — دستاویز کے متعلقہ حصے:' : 'Offline mode — the most relevant lines in the document:';
  return `${head}\n\n${hits.map((h) => `• ${h}`).join('\n')}`;
}

// ---------- offline "key facts": labelled fields found with simple patterns ----------
const DATE_VAL = /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}/;
const AMOUNT_VAL = /(?:Rs\.?|PKR)?\s?\d[\d,]*(?:\.\d+)?(?:\s?\/-)?/i;
const TIME_VAL = /\d{1,2}[:.]\d{2}\s*(?:AM|PM|A\.M\.|P\.M\.)?(?:\s*(?:to|-|–)\s*\d{1,2}[:.]\d{2}\s*(?:AM|PM|A\.M\.|P\.M\.)?)?/i;
// must contain a digit; bill reference numbers come in groups: "07 11234 5678900 U"
const ID_VAL = /(?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]{1,}(?: (?:\d[\d/-]*|[A-Z](?![\w]))){0,4}/i;
const MONTH_VAL = /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,-]*\d{2,4}|\d{1,2}[/-]\d{4}/i;

// [label pattern, English label, Urdu label, what the value must look like]
const FIELDS = [
  [/roll\s*(?:no|number|#)\.?/i, 'Roll number', 'رول نمبر', ID_VAL],
  [/(?:candidate(?:'s)?\s*name|name\s*of\s*(?:the\s*)?candidate|applicant(?:'s)?\s*name|consumer\s*name|student\s*name)/i, 'Name', 'نام', null],
  [/(?:post|position|applied\s*for|application\s*for|exam(?:ination)?\s*name)/i, 'Post / exam', 'عہدہ / امتحان', null],
  [/(?:test|exam(?:ination)?|interview)\s*date|date\s*of\s*(?:test|exam(?:ination)?|interview)/i, 'Test date', 'ٹیسٹ کی تاریخ', DATE_VAL],
  [/reporting\s*time/i, 'Reporting time', 'پہنچنے کا وقت', TIME_VAL],
  [/(?:test|exam|paper|interview)\s*time|timing/i, 'Test time', 'ٹیسٹ کا وقت', TIME_VAL],
  [/(?:venue|test\s*cent(?:re|er)|exam(?:ination)?\s*cent(?:re|er)|cent(?:re|er)\s*(?:name|address))/i, 'Test centre', 'ٹیسٹ سینٹر', null],
  [/bill(?:ing)?\s*month/i, 'Bill month', 'بل کا مہینہ', MONTH_VAL],
  [/(?:consumer\s*(?:no|number|id)|reference\s*(?:no|number)|ref\.?\s*no|customer\s*id|challan\s*(?:no|number))\.?/i, 'Reference / consumer no.', 'ریفرنس / کنزیومر نمبر', ID_VAL],
  [/(?<!(?:within|after)\s)(?:due\s*date|last\s*date)/i, 'Due date', 'آخری تاریخ', DATE_VAL],
  [/(?:payable\s*within\s*due\s*date|amount\s*payable|total\s*payable|net\s*payable|total\s*amount|amount\s*due)/i, 'Amount to pay', 'ادا کرنے والی رقم', AMOUNT_VAL],
  [/payable\s*after\s*due\s*date|after\s*due\s*date/i, 'Amount after due date', 'آخری تاریخ کے بعد رقم', AMOUNT_VAL],
  [/(?:late\s*payment\s*surcharge|lp\s*surcharge|late\s*fee|late\s*fine)/i, 'Late payment fine', 'تاخیر کا جرمانہ', AMOUNT_VAL],
  [/units?\s*(?:consumed|used)?/i, 'Units used', 'استعمال شدہ یونٹ', /\d[\d,]*/],
];

// "Father Name:" etc. – another label starting inside a value (two table cells read as one line)
const NEXT_LABEL = /\s+(?=(?:(?!(?:AM|PM)\b)[A-Z][\w.'/()-]*\s)?[A-Z][\w.'/()-]*\s?:)/; // labels are 1-2 words, e.g. "Father Name:"
const LEADING_LABEL = /^(?:[A-Z][\w.'/()-]*\s){0,3}[A-Z][\w.'/()-]*\s?:\s*/;

/** Find "Label: value" pairs (value on the same line, or on the next line in OCR'd tables). */
export function findKeyFacts(text) {
  const lines = String(text).split('\n').map((l) => l.trim());
  const facts = [];
  for (const [re, label_en, label_ur, want] of FIELDS) {
    for (let i = 0; i < lines.length; i++) {
      const m = re.exec(lines[i]);
      if (!m) continue;
      const after = lines[i].slice(m.index + m[0].length);
      // "Post Applied For: …" – the real label continues after our match; "Candidate Name: …" – it does not
      const labelGoesOn = !/^\s*[:#\-–|]/.test(after);
      let rest = after.replace(/^[\s:#.\-–|]+/, '');
      const ok = (v) => v && !(want === AMOUNT_VAL && !/\d{2,}/.test(v));
      let value = null;
      if (rest) {
        if (labelGoesOn) rest = rest.replace(LEADING_LABEL, '');
        rest = rest.split(/\s{3,}|\|/)[0].split(NEXT_LABEL)[0].trim();
        value = want ? want.exec(rest)?.[0].trim() : rest;
        if (!ok(value)) value = null;
      }
      // table header on this line ("Bill Month Issue Date Due Date"), values on the next line:
      // take the value that sits in the same column position
      if (!value && want && lines[i + 1] && !/:/.test(after)) {
        const pos = m.index / Math.max(1, lines[i].length);
        const next = lines[i + 1];
        const all = [...next.matchAll(new RegExp(want.source, `${want.flags.replace('g', '')}g`))].filter((x) => ok(x[0]));
        const best = all.sort((a, b) => Math.abs(a.index / next.length - pos) - Math.abs(b.index / next.length - pos))[0];
        value = best?.[0].trim() || null;
      }
      if (!value) continue;
      value = value.slice(0, 70);
      if (value.length < 2) continue;
      facts.push({ label_en, label_ur, value });
      break;
    }
  }
  // Urdu documents: "… 2026-12-27 تک …" is a deadline, "5,000 روپے جرمانہ" is a fine
  const has = (label) => facts.some((f) => f.label_en === label);
  const urDeadline = new RegExp(`(${DATE_VAL.source})\\s*(?:تک|سے پہلے)`).exec(text);
  if (urDeadline && !has('Due date')) facts.push({ label_en: 'Due date', label_ur: 'آخری تاریخ', value: urDeadline[1] });
  const urFine = /(\d[\d,]*)\s*روپے\s*(?:کا\s*)?جرمانہ/.exec(text);
  if (urFine && !has('Late payment fine')) facts.push({ label_en: 'Fine', label_ur: 'جرمانہ', value: `Rs. ${urFine[1]}` });
  return facts;
}

const TYPES = [
  [/roll\s*(?:no|number)\s*slip|admit\s*card|admission\s*slip|call\s*letter|test\s*cent(?:re|er)|رول\s*نمبر\s*سلپ/i, 'roll number slip / admit card', 'رول نمبر سلپ / داخلہ کارڈ'],
  [/gas\s*(?:bill|company)|sui\s*gas|mmbtu|hm3|گیس\s*کا\s*بل/i, 'gas bill', 'گیس کا بل'],
  [/electric(?:ity|al)?\s*(?:bill|supply|company)|kwh|units?\s*consumed|meter\s*reading|بجلی\s*کا\s*بل/i, 'electricity bill', 'بجلی کا بل'],
  [/water\s*(?:bill|charges|board)|sewerage/i, 'water bill', 'پانی کا بل'],
  [/challan|fee\s*voucher|deposit\s*slip|چالان/i, 'fee challan / deposit slip', 'فیس چالان'],
  [/agreement|tenan(?:t|cy)|landlord|lessor|lessee|معاہدہ|کرایہ\s*نامہ/i, 'agreement', 'معاہدہ'],
  [/summons|court|hearing|عدالت|سمن/i, 'court document', 'عدالتی کاغذ'],
  [/notice|show\s*cause|نوٹس|اطلاع\s*نامہ/i, 'notice', 'نوٹس'],
  [/application\s*form|applicant|undertaking|درخواست\s*فارم/i, 'application form', 'درخواست فارم'],
  [/\bbill\b/i, 'bill', 'بل'],
];
export function guessType(text) {
  for (const [re, en, ur] of TYPES) if (re.test(text)) return { en, ur };
  return { en: 'official document', ur: 'سرکاری کاغذ' };
}

/** Basic analysis without AI: document type + labelled key facts + rule-based dates, amounts and duties. */
export function offlineAnalysis(text) {
  const dates = extractDates(text);
  const amounts = extractAmounts(text);
  const duties = extractDuties(text);
  const { names } = extractParties(text);
  const type = guessType(text);
  const facts = findKeyFacts(text);
  const firstLine = String(text).split('\n').map((l) => l.trim()).find((l) => l.length > 3) || 'Document';
  // short readable snippet around a match (OCR text often has no full stops)
  const snippet = (index, len) => {
    const from = Math.max(0, index - 45);
    const raw = String(text).slice(from, index + len + 55).replace(/\s+/g, ' ').trim();
    return `${from > 0 ? '…' : ''}${raw}…`;
  };
  const deadlines = dates.filter((d) => d.isDeadline);
  const latest = (list) => [...list].sort((a, b) => String(b.iso || '').localeCompare(String(a.iso || '')))[0];
  const factDate = facts.find((f) => f.label_en === 'Due date' || f.label_en === 'Test date')?.value;
  const nextDate = factDate || (latest(deadlines) || latest(dates))?.value;
  const article = /^[aeiou]/i.test(type.en) ? 'an' : 'a';
  const factLine = (sep, key) => facts.slice(0, 5).map((f) => `${f[key]}: ${f.value}`).join(sep);

  const summary_en = [
    `Offline reading (no AI was used): this looks like ${article} ${type.en}.`,
    facts.length ? `The main details found are — ${factLine('; ', 'label_en')}.` : '',
    !facts.length && amounts.length ? `It mentions ${amounts.slice(0, 3).map((a) => a.value).join(', ')}.` : '',
    nextDate ? `The most important date seems to be ${nextDate}; check what must be done by then.` : '',
    'For a full explanation in simple English and Urdu the AI must be available — please check the original paper too.',
  ].filter(Boolean).join(' ');
  const summary_ur = [
    `آف لائن جائزہ (AI کے بغیر): یہ کاغذ ${type.ur} لگتا ہے۔`,
    facts.length ? `اہم معلومات: ${factLine('، ', 'label_ur')}۔` : '',
    nextDate ? `سب سے اہم تاریخ ${nextDate} لگتی ہے، اس سے پہلے ضروری کام کر لیں۔` : '',
    'مکمل اور آسان وضاحت کے لیے AI کا چلنا ضروری ہے، اصل کاغذ بھی ضرور دیکھیں۔',
  ].filter(Boolean).join(' ');

  return {
    title: facts.find((f) => f.label_en === 'Post / exam')?.value || firstLine.slice(0, 80),
    documentType: `${type.en[0].toUpperCase()}${type.en.slice(1)} (offline analysis)`,
    language: /[\u0600-\u06FF]/.test(text) ? 'Urdu' : 'English',
    urgency: deadlines.length ? 'high' : dates.length ? 'medium' : 'low',
    keyFacts: facts,
    summary_en,
    summary_ur,
    keyPoints_en: [
      ...amounts.slice(0, 3).map((a) => `Amount mentioned: ${a.value}`),
      ...deadlines.slice(0, 3).map((d) => `Deadline: ${d.value}`),
    ],
    keyPoints_ur: [
      ...amounts.slice(0, 3).map((a) => `رقم: ${a.value}`),
      ...deadlines.slice(0, 3).map((d) => `آخری تاریخ: ${d.value}`),
    ],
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
