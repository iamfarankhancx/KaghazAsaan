// Rule-based (offline) information extraction.
// Used for: (1) highlighting dates/amounts/duties in the document text,
// (2) a fallback when no AI key is available, (3) cross-checking AI output.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_RE = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

export const DATE_PATTERNS = [
  /\b\d{4}-\d{1,2}-\d{1,2}\b/g, // 2027-01-15
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, // 15-01-2027, 15/1/27
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?${MONTH_RE}\\.?,?\\s+\\d{4}\\b`, 'gi'), // 1st day of December, 2026
  new RegExp(`\\b${MONTH_RE}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`, 'gi'), // January 15, 2027
];

export const AMOUNT_PATTERNS = [
  /(?:Rs\.?|PKR|USD|US\$|\$|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?\/-)?(?:\s?(?:lakh|lac|million|crore|thousand|billion))?/gi,
  /\b\d[\d,]*(?:\.\d+)?\s?(?:\/-\s?)?(?:rupees|روپے|روپیہ)/gi,
];

const DEADLINE_RE = /\b(on or before|before|not later than|no later than|within|last date|due date|deadline|by the|expir(?:y|es|ing)|failing which)\b/i;
const DUTY_RE = /\b(shall|must|is required to|are required to|required to|is directed to|hereby directed|is liable|are liable|obliged to|responsibility of|shall be borne|should)\b/i;
const ORG_RE = /\b(?:[A-Z][A-Za-z&.]*\s){0,5}(?:Company|Authority|Department|Office|Bank|Limited|Ltd\.?|University|Board|Corporation|Court|Council|Commission|Ministry|Directorate)\b(?:\s\([A-Z]{2,}\))?/g;
const PERSON_RE = /\b(?:Mr|Mrs|Ms|Miss|Dr|Mst)\.?\s+(?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,3}/g;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/g;

function collect(text, patterns) {
  const found = [];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) found.push({ value: m[0].trim(), index: m.index, end: m.index + m[0].length });
  }
  // remove overlaps (keep the longest match at a position)
  found.sort((a, b) => a.index - b.index || b.end - a.end);
  const out = [];
  for (const f of found) {
    const last = out[out.length - 1];
    if (last && f.index < last.end) continue;
    out.push(f);
  }
  return out;
}

/** Convert a date string to ISO (YYYY-MM-DD). Pakistan uses day-first (DD-MM-YYYY). */
export function toISODate(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  let y, m, d;
  let r;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = r.map(Number);
  else if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) {
    [, d, m, y] = r.map(Number);
    if (y < 100) y += 2000;
  } else if ((r = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+(?:day\s+of\s+)?([A-Za-z]+)\.?,?\s+(\d{4})$/i))) {
    d = Number(r[1]); m = MONTHS[r[2].toLowerCase()]; y = Number(r[3]);
  } else if ((r = s.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i))) {
    m = MONTHS[r[1].toLowerCase()]; d = Number(r[2]); y = Number(r[3]);
  } else return '';
  if (!m || m > 12 || !d || d > 31) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return ''; // e.g. 31-02-2027
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Sentence boundary: after . ! ? ۔ ؟ (but not after abbreviations such as "Rs.", "No.", "Mr."),
// a blank line, or a new numbered / lettered / bulleted line.
const BOUNDARY = /(?<!\b(?:Rs|No|Mr|Mrs|Ms|Dr|Mst|St|Sr|Jr|Ltd|Co|vs|i\.e|e\.g|M\/s|Sec|Art|Ref)\.)(?<=[.!?۔؟])\s+|\n{2,}|\n(?=\s*(?:\d+\.|\([a-z]\)|[-•]))/gi;

/** [start, end] character spans of each sentence in the original text. */
export function sentenceSpans(text) {
  const t = String(text);
  const spans = [];
  let start = 0;
  for (const m of t.matchAll(BOUNDARY)) {
    spans.push([start, m.index]);
    start = m.index + m[0].length;
  }
  spans.push([start, t.length]);
  return spans;
}

const clean = (s) => s.replace(/\s+/g, ' ').trim();

/** Split text into sentences (handles English and Urdu full stop "۔"). */
export function splitSentences(text) {
  const t = String(text).replace(/\r/g, '');
  return sentenceSpans(t).map(([a, b]) => clean(t.slice(a, b))).filter((s) => s.length > 3);
}

/** The sentence that contains character position `index`. */
function sentenceAround(text, index) {
  const span = sentenceSpans(text).find(([a, b]) => index >= a && index < b);
  return span ? clean(text.slice(span[0], span[1])) : '';
}

export function extractDates(text) {
  return collect(text, DATE_PATTERNS).map((d) => {
    const context = sentenceAround(text, d.index);
    return { ...d, iso: toISODate(d.value), context, isDeadline: DEADLINE_RE.test(context) };
  });
}

export function extractAmounts(text) {
  return collect(text, AMOUNT_PATTERNS).map((a) => ({ ...a, context: sentenceAround(text, a.index) }));
}

export function extractDuties(text) {
  return splitSentences(text).filter((s) => DUTY_RE.test(s) && s.length < 600);
}

export function extractParties(text) {
  const names = new Map();
  for (const re of [ORG_RE, PERSON_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const v = m[0].replace(/\s+/g, ' ').trim();
      if (v.split(' ').length >= 2 && !names.has(v.toLowerCase())) names.set(v.toLowerCase(), v);
    }
  }
  const cnics = [...new Set(text.match(CNIC_RE) || [])];
  return { names: [...names.values()].slice(0, 12), cnics };
}

/** Ranges for <mark> highlighting in the document viewer. */
export function highlightRanges(text, extraTerms = []) {
  const ranges = [
    ...collect(text, DATE_PATTERNS).map((r) => ({ ...r, type: 'date' })),
    ...collect(text, AMOUNT_PATTERNS).map((r) => ({ ...r, type: 'amount' })),
  ];
  // duty keywords
  const dutyWords = /\b(shall|must|is required to|are required to|hereby directed|directed to|liable|failing which|not later than|on or before)\b/gi;
  let m;
  while ((m = dutyWords.exec(text))) ranges.push({ value: m[0], index: m.index, end: m.index + m[0].length, type: 'duty' });
  for (const term of extraTerms) {
    if (!term || term.length < 4) continue;
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    while ((m = re.exec(text))) ranges.push({ value: m[0], index: m.index, end: m.index + m[0].length, type: 'party' });
  }
  ranges.sort((a, b) => a.index - b.index || b.end - a.end);
  const out = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last && r.index < last.end) continue;
    out.push(r);
  }
  return out;
}

/** Days from today until an ISO date (negative = overdue). */
export function daysUntil(iso, today = new Date()) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - now) / 86400000);
}

export function describeDays(n) {
  if (n == null) return '';
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n > 0) return `in ${n} days`;
  return `${Math.abs(n)} day${n === -1 ? '' : 's'} ago`;
}
