// Builds the presentation from ONE slide spec into two files:
//   docs/Presentation.pptx  (editable PowerPoint, pptxgenjs, theme + layouts + sections + speaker notes)
//   docs/Presentation.pdf   (same slides rendered by Edge/Chrome from HTML, used for visual QA too)
// Usage: node scripts/build-slides.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const require = createRequire(import.meta.url);
const pptxgen = require('pptxgenjs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const lucide = require('lucide-react');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs');
const ASSETS = path.join(OUT, 'slides', 'assets');
const GEN = path.join(OUT, 'slides', 'generated');
fs.mkdirSync(GEN, { recursive: true });
const GITHUB = 'github.com/iamfarankhancx/KaghazAsaan';
const executablePath = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => fs.existsSync(p));
const font = (f) => pathToFileURL(path.join(ROOT, 'node_modules', '@fontsource', f)).href;

// ---------------- theme ----------------
const THEME = {
  name: 'KaghazAsaan',
  headFontFace: 'Calibri',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '0F172A', lt1: 'FFFFFF', dk2: '064E3B', lt2: 'ECFDF5',
    accent1: '047857', accent2: 'F59E0B', accent3: '1D4ED8', accent4: '7C3AED', accent5: 'DC2626', accent6: '475569',
    hlink: '047857', folHlink: '065F46',
  },
};
const SCHEME = { text1: 'dk1', background1: 'lt1', text2: 'dk2', background2: 'lt2', accent1: 'accent1', accent2: 'accent2', accent3: 'accent3', accent4: 'accent4', accent5: 'accent5', accent6: 'accent6' };
const hex = (c) => (SCHEME[c] ? THEME.colors[SCHEME[c]] : c);
const W = 13.333, H = 7.5;

// ---------------- asset helpers (icons + Urdu text rendered by the browser) ----------------
const browser = await puppeteer.launch({ executablePath, headless: true });
const page = await browser.newPage();
const pngSize = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };

// one shared page: serialise renders, otherwise parallel calls race on setContent
let renderQueue = Promise.resolve();
function renderHtmlPng(...args) {
  const run = renderQueue.then(() => renderHtmlPngNow(...args));
  renderQueue = run.catch(() => {});
  return run;
}
async function renderHtmlPngNow(html, file, width, height) {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Nastaliq; font-weight: 400; src: url(${font('noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2')}); }
    @font-face { font-family: Nastaliq; font-weight: 700; src: url(${font('noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-700-normal.woff2')}); }
    html,body{margin:0;background:transparent}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const el = await page.$('#x');
  await el.screenshot({ path: file, omitBackground: true });
}
const iconCache = new Map();
async function iconPng(name, color = 'FFFFFF') {
  const key = `${name}-${color}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const Icon = lucide[name];
  if (!Icon) throw new Error(`lucide icon not found: ${name}`);
  const svg = renderToStaticMarkup(React.createElement(Icon, { size: 256, color: `#${color}`, strokeWidth: 2 }));
  const file = path.join(GEN, `icon-${key}.png`);
  await renderHtmlPng(`<div id="x" style="width:256px;height:256px">${svg}</div>`, file, 256, 256);
  iconCache.set(key, file);
  return file;
}
let urduN = 0;
async function urduPng(text, color = '064E3B', px = 64, bold = false) {
  const file = path.join(GEN, `urdu-${++urduN}.png`);
  await renderHtmlPng(`<div id="x" dir="rtl" style="display:inline-block;font-family:Nastaliq;font-weight:${bold ? 700 : 400};font-size:${px}px;line-height:2.1;color:#${color};padding:0 6px;white-space:nowrap">${text}</div>`, file, 2400, 400);
  return file;
}
const logoPng = path.join(GEN, 'logo.png');
await renderHtmlPng(`<div id="x" style="width:256px;height:256px">${fs.readFileSync(path.join(ROOT, 'client', 'public', 'logo.svg'), 'utf8').replace('<svg ', '<svg width="256" height="256" ')}</div>`, logoPng, 256, 256);

// ---------------- element builders ----------------
const T = (x, y, w, h, text, o = {}) => ({ type: 'text', x, y, w, h, text, ...o });
const B = (x, y, w, h, items, o = {}) => ({ type: 'bullets', x, y, w, h, items, size: 16, ...o });
const R = (x, y, w, h, fill, o = {}) => ({ type: 'rect', x, y, w, h, fill, ...o });
const IMG = (file, x, y, w, h, o = {}) => ({ type: 'image', file, x, y, w, h, ...o });
// image fitted into a box (keeps aspect ratio), aligned top-left/center
function fit(file, x, y, w, h, o = {}) {
  const s = pngSize(file);
  const r = Math.min(w / s.w, h / s.h);
  const iw = s.w * r, ih = s.h * r;
  const ax = o.align === 'left' ? x : o.align === 'right' ? x + w - iw : x + (w - iw) / 2;
  const ay = o.valign === 'top' ? y : y + (h - ih) / 2;
  return IMG(file, ax, ay, iw, ih, { border: o.border !== false, shadow: o.shadow !== false });
}
async function iconTile(name, x, y, size = 0.62, bg = 'accent1', color = 'FFFFFF') {
  return [R(x, y, size, size, bg, { radius: 0.14 }), IMG(await iconPng(name, color), x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6, { border: false, shadow: false })];
}
async function urdu(text, x, y, h, color, o = {}) {
  const file = await urduPng(text, hex(color), 72, o.bold);
  const s = pngSize(file);
  let w = (s.w / s.h) * h, ih = h, iy = y;
  if (o.maxW && w > o.maxW) { ih = h * (o.maxW / w); w = o.maxW; iy = y + (h - ih) / 2; }
  return IMG(file, o.alignRight ? x - w : x, iy, w, ih, { border: false, shadow: false });
}
const asset = (n) => path.join(ASSETS, `${n}.png`);

// ---------------- slides ----------------
const slides = [];
const add = (s) => slides.push(s);

// 1 — Title
add({
  layout: 'DARK', section: 'Introduction',
  notes: 'Presenter: M. Faran Ishfaq. Introduce the group and the project. KaghazAsaan means "paper made easy". One sentence: upload any official letter and understand it in simple Urdu or English. Mention it is free and for understanding only, not legal advice.',
  els: [
    IMG(logoPng, 0.8, 1.15, 1.05, 1.05, { border: false, shadow: false }),
    T(0.8, 2.35, 7.2, 1.0, 'KaghazAsaan', { size: 54, bold: true, color: 'FFFFFF', font: 'head' }),
    await urdu('کاغذ آسان', 0.8, 3.3, 0.95, 'A7F3D0'),
    T(0.8, 4.35, 7.0, 0.95, 'Official Document Simplifier — understand any official letter, notice or agreement in simple Urdu or English', { size: 20, color: 'FFFFFF' }),
    T(0.8, 5.65, 7.0, 0.7, 'Group 12 · Project B-10 · BS Software Engineering, 7th Semester', { size: 14, color: 'A7F3D0' }),
    R(8.55, 1.15, 4.0, 5.2, '065F46', { radius: 0.18 }),
    T(8.95, 1.45, 3.2, 0.5, 'Team', { size: 22, bold: true, color: 'FFFFFF' }),
    ...[['Haleema Niaz', '41037'], ['M. Faran Ishfaq', '41000'], ['Fatima tu Zahra', '40986'], ['Iqra Arooj', '40998']].flatMap(([n, r], i) => [
      T(8.95, 2.2 + i * 0.95, 3.2, 0.42, n, { size: 18, bold: true, color: 'FFFFFF' }),
      T(8.95, 2.62 + i * 0.95, 3.2, 0.34, `Roll No. ${r}`, { size: 14, color: 'A7F3D0' }),
    ]),
  ],
});

// 2 — Problem
add({
  layout: 'CONTENT', section: 'Introduction', title: 'Official papers speak a language most people cannot read',
  notes: 'Presenter: M. Faran Ishfaq. Explain the problem with the example on the right: a real-style disconnection notice sentence. People miss deadlines and pay surcharges because the important facts are hidden in legal English. Then show how the same sentence looks after KaghazAsaan.',
  els: [
    ...(await Promise.all([
      ['Scale', 'Difficult legal English', '"hereinafter", "failing which", "without prejudice" …'],
      ['CalendarClock', 'Hidden deadlines and amounts', 'Due dates, surcharges and penalties are buried in long paragraphs.'],
      ['TriangleAlert', 'Costly mistakes', 'Missed dates mean disconnection, tax penalties or a lost security deposit.'],
    ].map(async ([ic, h, t], i) => [
      R(0.6, 1.45 + i * 1.75, 5.7, 1.5, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, 0.85, 1.72 + i * 1.75)),
      T(1.7, 1.66 + i * 1.75, 4.4, 0.42, h, { size: 18, bold: true, color: 'text2' }),
      T(1.7, 2.08 + i * 1.75, 4.4, 0.72, t, { size: 14, color: '334155' }),
    ]))).flat(),
    T(6.85, 1.45, 5.9, 0.36, 'BEFORE — what the notice says', { size: 12, bold: true, color: 'accent6' }),
    R(6.85, 1.85, 5.9, 1.75, 'F1F5F9', { radius: 0.12 }),
    T(7.1, 2.0, 5.4, 1.45, '"You are hereby directed to clear the aforesaid outstanding amount on or before 05-01-2027, failing which the electricity supply to your premises shall be disconnected without any further notice."', { size: 15, italic: true, color: '334155', font: 'Cambria' }),
    T(6.85, 3.85, 5.9, 0.36, 'AFTER — what KaghazAsaan says', { size: 12, bold: true, color: 'accent1' }),
    R(6.85, 4.25, 5.9, 2.25, 'background2', { radius: 0.12, line: 'A7F3D0' }),
    T(7.1, 4.4, 5.4, 0.85, 'Pay Rs. 18,450 by 5 January 2027, or your electricity will be cut without more warning.', { size: 17, bold: true, color: 'text2' }),
    await urdu('5 جنوری 2027 تک 18,450 روپے ادا کریں، ورنہ بجلی کاٹ دی جائے گی۔', 12.5, 5.4, 0.72, 'text2', { alignRight: true, maxW: 5.4 }),
  ],
});

// 3 — Solution
add({
  layout: 'CONTENT', section: 'Solution', title: 'KaghazAsaan turns a notice into a clear action list',
  notes: 'Presenter: Haleema Niaz. Walk through the five modules from left to right – these are exactly the five modules required in the project brief. Then the three principles at the bottom: bilingual, zero cost, private.',
  els: [
    ...(await Promise.all([
      ['ScanText', 'Upload & OCR', 'PDF or photo → text in the browser'],
      ['Sparkles', 'Simple summary', 'Plain English + simple Urdu'],
      ['CalendarClock', 'Key information', 'Dates, amounts, parties, duties'],
      ['MessageCircle', 'Ask questions', 'Urdu, Roman Urdu or English'],
      ['FileDown', 'Export PDF', 'Share or print the summary'],
    ].map(async ([ic, h, t], i) => {
      const x = 0.6 + i * 2.5;
      return [
        ...(await iconTile(ic, x + 0.74, 1.6, 0.85)),
        T(x, 1.32, 0.5, 0.4, String(i + 1), { size: 14, bold: true, color: 'accent2' }),
        T(x, 2.6, 2.3, 0.45, h, { size: 18, bold: true, color: 'text2', align: 'center' }),
        T(x, 3.05, 2.3, 0.7, t, { size: 14, color: '334155', align: 'center' }),
        ...(i < 4 ? [T(x + 2.17, 1.78, 0.45, 0.5, '→', { size: 26, color: 'accent6', align: 'center' })] : []),
      ];
    }))).flat(),
    ...(await Promise.all([
      ['Languages', 'Bilingual', 'Every explanation in English and in simple Urdu script (right-to-left, Nastaliq).'],
      ['Wallet', 'Zero cost', 'Only free tiers and open-source libraries. No credit card anywhere.'],
      ['ShieldCheck', 'Private & safe', 'OCR runs in your browser; API keys stay on the server in .env.'],
    ].map(async ([ic, h, t], i) => {
      const x = 0.6 + i * 4.1;
      return [
        R(x, 4.35, 3.85, 2.15, 'background2', { radius: 0.12 }),
        ...(await iconTile(ic, x + 0.25, 4.6, 0.55)),
        T(x + 0.95, 4.62, 2.7, 0.45, h, { size: 18, bold: true, color: 'text2' }),
        T(x + 0.25, 5.3, 3.4, 1.05, t, { size: 14, color: '334155' }),
      ];
    }))).flat(),
  ],
});

// 4 — Workspace
add({
  layout: 'CONTENT', section: 'Solution', title: 'One screen: the original on the left, the explanation on the right',
  notes: 'Presenter: Haleema Niaz. This is the main workspace (start the live demo here). Point at the colour highlights in the original text, the urgency banner and the four tabs. Mention that the source of every result is shown (Gemini, Groq, Demo or Offline).',
  els: [
    fit(asset('summary-en'), 0.6, 1.35, 8.6, 5.4, { align: 'left' }),
    B(9.55, 1.4, 3.2, 5.3, [
      'Highlights in the original: dates, amounts, duty words, parties',
      'Urgency banner: low / medium / high',
      'Four tabs: Summary · Key info · Ask · Export',
      'Source of each result is shown: Gemini, Groq, Demo or Offline',
    ], { size: 15 }),
  ],
});

// 5 — Architecture
add({
  layout: 'CONTENT', section: 'Design', title: 'Three tiers: browser, a small Express server, free cloud AI',
  notes: 'Presenter: M. Faran Ishfaq. Browser does OCR, extraction, export and storage. The Express server only holds the keys, builds prompts and calls Gemini, with Groq as fallback. Only extracted text goes to the AI.',
  els: [
    fit(path.join(OUT, 'diagrams', 'architecture.png'), 0.6, 1.3, 8.6, 5.5, { align: 'left', shadow: false }),
    B(9.5, 1.4, 3.25, 5.3, [
      'Browser: React UI, pdf.js + Tesseract.js OCR, jsPDF export, Web Speech, localStorage',
      'Express API: /analyze, /chat, /ocr, /health — keys in server/.env',
      'AI: Gemini 3.5 Flash-Lite, automatic fallback to Groq Llama 3.3',
      'Only extracted text is sent to the AI',
    ], { size: 14 }),
  ],
});

// 6 — Use cases
add({
  layout: 'CONTENT', section: 'Design', title: 'Use cases: one citizen, two supporting systems',
  notes: 'Presenter: Fatima tu Zahra. Explain include vs extend: uploading always includes text extraction; listening, reminders, voice questions and txt/print are optional extensions. The AI API supports summary, key info and chat.',
  els: [
    fit(path.join(OUT, 'diagrams', 'use-case.png'), 0.6, 1.3, 7.9, 5.5, { align: 'left', shadow: false }),
    B(8.85, 1.4, 3.9, 5.3, [
      'Primary actor: citizen / user (consumer, tenant, taxpayer, student)',
      'Supporting systems: Gemini/Groq AI API and Tesseract.js/pdf.js',
      '«include»: upload always extracts text (OCR)',
      '«extend»: listen, deadline reminder, voice question, .txt/print, correct OCR text',
    ], { size: 14 }),
  ],
});

// 7..11 — modules
async function moduleSlide(n, title, icon, heading, bullets, img, notes, imgW = 6.3) {
  add({
    layout: 'CONTENT', section: 'Modules', title, notes,
    els: [
      ...(await iconTile(icon, 0.6, 1.45, 0.62)),
      T(1.4, 1.5, 4.9, 0.5, `Module ${n} · ${heading}`, { size: 18, bold: true, color: 'accent1' }),
      B(0.6, 2.3, 12.73 - imgW - 1.35, 4.4, bullets, { size: 16 }),
      fit(img, 13.33 - 0.6 - imgW, 1.35, imgW, 5.45, { align: 'right' }),
    ],
  });
}
await moduleSlide(1, 'Any PDF or photo becomes text, right in the browser', 'ScanText', 'Upload & OCR', [
  'Digital PDF → pdf.js reads the text layer in under 2 seconds',
  'Scanned page or phone photo → Tesseract.js OCR in English, Urdu or both',
  'Optional Gemini Vision OCR for difficult Urdu scans',
  'OCR text can be corrected and re-analysed',
], asset('ocr'), 'Presenter: Haleema Niaz. Demo: upload samples/electricity-notice-photo.png. Show the progress screen, then the recognised text with highlights. Explain the scanned-page detection: fewer than 40 characters on a PDF page means it is a scan, so we render it and OCR it.', 7.0);
await moduleSlide(2, 'Plain English and simple Urdu, side by side', 'Sparkles', 'Simple summary', [
  'Gemini prompt: class-6 English, everyday Urdu, only facts from the document',
  'Key points and numbered "what you should do" steps',
  'English / اردو / Both toggle, Listen button (Web Speech API)',
  'Urdu shown right-to-left in Nastaliq; dates never reversed',
], asset('summary-ur'), 'Presenter: Fatima tu Zahra. Switch the toggle to Urdu and then Both. Mention the JSON schema the AI must follow, and the bug we found: dates inside Urdu text appeared reversed until we marked them left-to-right.', 5.5);
await moduleSlide(3, 'Every date, amount, party and duty pulled out', 'CalendarClock', 'Key information', [
  'Dates sorted on a timeline with deadline badges and a live countdown',
  '"Add reminder" downloads a calendar event (.ics)',
  'Amount cards, parties, and a who-must-do-what table',
  'Rule-based scanner cross-checks the AI\'s dates and amounts',
], asset('keyinfo'), 'Presenter: Fatima tu Zahra. Open the Key info tab. Point out "in 11 days" countdowns and the cross-check row at the bottom that comes from our own regular-expression extractor (extract.js), not from the AI.', 4.45);
await moduleSlide(4, 'Ask in Urdu, Roman Urdu or English', 'MessageCircle', 'Question-answer chat', [
  'Answers come only from the document; otherwise "not mentioned"',
  'Last 8 messages kept as context for follow-up questions',
  'Suggested questions and voice input (Urdu or English)',
  'Legal questions → explains the document and suggests a lawyer',
], asset('chat'), 'Presenter: Iqra Arooj. Ask "Kitni raqam deni hai?" and an Urdu question live. Then ask something not in the document to show it does not invent answers.', 5.5);
await moduleSlide(5, 'One click to a shareable PDF', 'FileDown', 'Export summary as PDF', [
  'A4 PDF made with jsPDF: summary, dates, amounts, parties, duties',
  'English, Urdu or both; optional Q&A chat',
  'Urdu drawn with the browser\'s text engine so letters join correctly',
  'Also: .txt download and Print; disclaimer on every page',
], asset('export'), 'Presenter: Iqra Arooj. Click Download PDF and open the file. Mention the problem we solved: html2canvas could not handle Tailwind oklch colours or Urdu shaping, so English blocks use html-to-image and Urdu blocks are drawn on a canvas.', 5.5);

// 12 — Reliability
add({
  layout: 'CONTENT', section: 'Quality', title: 'It keeps working when the free AI limit runs out',
  notes: 'Presenter: M. Faran Ishfaq. Free tiers have daily limits (the brief asks for a demo mode). Walk through the chain: Gemini, then Groq, then cached result, then saved demo output, then offline rules. The user always gets an answer and a clear message.',
  els: [
    ...(await Promise.all([
      ['Sparkles', 'Gemini', 'primary AI', 'accent1'],
      ['Bot', 'Groq', 'automatic fallback', 'accent3'],
      ['Database', 'Cache', 'same text → no API call', 'accent6'],
      ['FlaskConical', 'Demo mode', 'saved outputs', 'accent4'],
      ['WifiOff', 'Offline rules', 'regex extraction + search', 'accent2'],
    ].map(async ([ic, h, t, c], i) => {
      const x = 0.6 + i * 2.5;
      return [
        R(x, 1.45, 2.2, 2.2, 'FFFFFF', { radius: 0.14, line: 'CBD5E1' }),
        ...(await iconTile(ic, x + 0.78, 1.65, 0.64, c)),
        T(x + 0.1, 2.42, 2.0, 0.45, h, { size: 18, bold: true, color: 'text2', align: 'center' }),
        T(x + 0.1, 2.88, 2.0, 0.65, t, { size: 13, color: '475569', align: 'center' }),
        ...(i < 4 ? [T(x + 2.17, 2.2, 0.36, 0.5, '→', { size: 24, color: 'accent6', align: 'center' })] : []),
      ];
    }))).flat(),
    R(0.6, 4.05, 5.95, 2.6, 'background2', { radius: 0.12 }),
    ...(await iconTile('KeyRound', 0.85, 4.3, 0.55)),
    T(1.55, 4.32, 4.8, 0.45, 'Keys stay secret', { size: 18, bold: true, color: 'text2' }),
    B(0.85, 5.0, 5.5, 1.55, ['Keys only in server/.env (git-ignored)', '.env.example shared instead', 'The browser never sees a key'], { size: 14 }),
    R(6.8, 4.05, 5.95, 2.6, 'background2', { radius: 0.12 }),
    ...(await iconTile('TriangleAlert', 7.05, 4.3, 0.55, 'accent2')),
    T(7.75, 4.32, 4.8, 0.45, 'Friendly errors, no crashes', { size: 18, bold: true, color: 'text2' }),
    B(7.05, 5.0, 5.5, 1.55, ['HTTP 429 → "free limit reached" + fallback', 'Wrong key, timeout or server offline → clear message', 'Tested automatically (TC16)'], { size: 14 }),
  ],
});

// 13 — Testing
const e2e = JSON.parse(fs.readFileSync(path.join(OUT, 'test-results.json'), 'utf8'));
const e2ePass = e2e.results.filter((r) => r.status === 'Pass').length;
const unitCount = (fs.readFileSync(path.join(OUT, 'TEST_CASES.md'), 'utf8').match(/^\| U\d+ /gm) || []).length;
const unitPass = (fs.readFileSync(path.join(OUT, 'TEST_CASES.md'), 'utf8').match(/^\| U\d+ .*\| Pass \|$/gm) || []).length;
const pick = ['TC03', 'TC07', 'TC09', 'TC13', 'TC16'].map((id) => e2e.results.find((r) => r.id === id));
add({
  layout: 'CONTENT', section: 'Quality', title: `All ${e2e.results.length} end-to-end and ${unitCount} unit tests pass`,
  notes: `Presenter: Iqra Arooj. Tests are automated: npm test (unit) and npm run test:e2e (drives the real app in headless Edge, uploads real files, downloads the PDF). AI cases use a mock server with the same format as Gemini, so no quota is used. Two real bugs were found by tests: sentence splitting after "Rs." and reversed dates in Urdu. Full table is in the report and docs/TEST_CASES.md.`,
  els: [
    ...[[`${e2ePass}/${e2e.results.length}`, 'end-to-end test cases passed'], [`${unitPass}/${unitCount}`, 'unit tests passed'], ['2', 'real bugs found and fixed']].flatMap(([v, l], i) => [
      R(0.6 + i * 4.1, 1.4, 3.85, 1.55, 'background2', { radius: 0.12 }),
      T(0.6 + i * 4.1, 1.5, 3.85, 0.85, v, { size: 40, bold: true, color: 'accent1', align: 'center' }),
      T(0.6 + i * 4.1, 2.35, 3.85, 0.45, l, { size: 14, color: '334155', align: 'center' }),
    ]),
    { type: 'table', x: 0.6, y: 3.25, w: 12.13, colW: [0.9, 3.4, 6.73, 1.1], size: 12,
      rows: [['ID', 'Test case', 'Actual result', 'Result'], ...pick.map((r) => [r.id, r.title, r.actual.length > 95 ? r.actual.slice(0, 92) + '…' : r.actual, r.status])] },
  ],
});

// 14 — Tech stack
add({
  layout: 'CONTENT', section: 'Quality', title: 'Built only with free, open tools',
  notes: 'Presenter: Iqra Arooj. Everything is free: Gemini and Groq free tiers, and open-source libraries. Point out which run in the browser and which on the server.',
  els: (await Promise.all([
    ['Code', 'React + Vite + Tailwind', 'responsive UI'],
    ['Server', 'Node.js + Express', 'API, keys in .env'],
    ['Sparkles', 'Google Gemini API', 'summary, extraction, chat'],
    ['Bot', 'Groq · Llama 3.3', 'automatic fallback'],
    ['ScanText', 'Tesseract.js', 'OCR: English + Urdu'],
    ['FileText', 'pdf.js', 'read PDFs'],
    ['FileDown', 'jsPDF', 'export summary'],
    ['Volume2', 'Web Speech API', 'listen + voice input'],
  ].map(async ([ic, h, t], i) => {
    const x = 0.6 + (i % 4) * 3.1, y = 1.45 + Math.floor(i / 4) * 2.65;
    return [
      R(x, y, 2.85, 2.35, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, x + 0.25, y + 0.28, 0.62)),
      T(x + 0.25, y + 1.05, 2.45, 0.5, h, { size: 17, bold: true, color: 'text2' }),
      T(x + 0.25, y + 1.55, 2.45, 0.6, t, { size: 14, color: '334155' }),
    ];
  }))).flat(),
});

// 15 — Limitations / future
add({
  layout: 'CONTENT', section: 'Wrap-up', title: 'Honest limits, and where we go next',
  notes: 'Presenter: Fatima tu Zahra. Be honest about limitations: AI can be wrong (so it is not legal advice), free limits, OCR on bad photos. Then future work: local AI with Ollama/WebLLM, better Urdu OCR, reply-letter drafts, mobile app with reminders.',
  els: [
    R(0.6, 1.45, 5.95, 5.2, 'F1F5F9', { radius: 0.12 }),
    ...(await iconTile('TriangleAlert', 0.85, 1.7, 0.55, 'accent2')),
    T(1.55, 1.72, 4.8, 0.45, 'Limitations', { size: 20, bold: true, color: 'text1' }),
    B(0.85, 2.45, 5.5, 4.05, ['AI can make mistakes — not legal advice', 'Free tiers have daily request limits', 'Needs internet for AI and the first OCR model download', 'OCR is weaker on blurred, handwritten or Urdu print', 'Long documents cut to 30,000 characters / 15 pages'], { size: 15 }),
    R(6.8, 1.45, 5.95, 5.2, 'background2', { radius: 0.12 }),
    ...(await iconTile('Rocket', 7.05, 1.7, 0.55)),
    T(7.75, 1.72, 4.8, 0.45, 'Future work', { size: 20, bold: true, color: 'text2' }),
    B(7.05, 2.45, 5.5, 4.05, ['Fully offline AI (Ollama or WebLLM in the browser)', 'Better Urdu Nastaliq OCR and handwriting', 'Draft reply letters, e.g. an installment request', 'Mobile app with camera, WhatsApp sharing and deadline alerts', 'More languages: Sindhi, Punjabi, Pashto'], { size: 15 }),
  ],
});

// 16 — Team
add({
  layout: 'CONTENT', section: 'Wrap-up', title: 'Who built what',
  notes: 'Each member says one sentence about their own part. Everyone should be able to explain any part of the code (viva).',
  els: (await Promise.all([
    ['Users', 'M. Faran Ishfaq', '41000', 'Group lead · Express server · Gemini + Groq integration · fallback & cache · GitHub'],
    ['ScanText', 'Haleema Niaz', '41037', 'Module 1: upload and OCR (pdf.js, Tesseract.js, Gemini Vision) · test files'],
    ['Languages', 'Fatima tu Zahra', '40986', 'Modules 2 & 3: bilingual summary UI, key-info extraction & highlighting · SRS & diagrams'],
    ['FileDown', 'Iqra Arooj', '40998', 'Modules 4 & 5: chat with voice, PDF export · test cases · report & slides'],
  ].map(async ([ic, n, r, t], i) => {
    const x = 0.6 + (i % 2) * 6.2, y = 1.45 + Math.floor(i / 2) * 2.65;
    return [
      R(x, y, 5.93, 2.35, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, x + 0.28, y + 0.3, 0.7)),
      T(x + 1.2, y + 0.3, 4.5, 0.45, n, { size: 20, bold: true, color: 'text2' }),
      T(x + 1.2, y + 0.75, 4.5, 0.35, `Roll No. ${r}`, { size: 14, color: 'accent1' }),
      T(x + 0.28, y + 1.25, 5.4, 0.95, t, { size: 14, color: '334155' }),
    ];
  }))).flat(),
});

// 17 — Thanks
add({
  layout: 'DARK', section: 'Wrap-up',
  notes: 'Thank the panel and invite questions. Keep the app open in the browser for any live demo request. If the internet or AI limit fails, switch on Demo mode.',
  els: [
    IMG(logoPng, 0.8, 1.2, 0.95, 0.95, { border: false, shadow: false }),
    T(0.8, 2.35, 8, 1.1, 'Thank you — questions?', { size: 48, bold: true, color: 'FFFFFF', font: 'head' }),
    await urdu('شکریہ! سوالات؟', 0.8, 3.45, 0.95, 'A7F3D0'),
    R(0.8, 4.75, 8.2, 1.55, '065F46', { radius: 0.14 }),
    T(1.1, 4.9, 7.7, 0.45, GITHUB, { size: 20, bold: true, color: 'FFFFFF' }),
    T(1.1, 5.4, 7.7, 0.75, 'Run it: npm install  →  add a free Gemini key to server/.env  →  npm run dev', { size: 15, color: 'D1FAE5' }),
    T(9.4, 6.25, 3.3, 0.5, 'For understanding only — not legal advice', { size: 11, color: 'A7F3D0', align: 'right' }),
  ],
});

// ---------------- renderer 1: PPTX ----------------
const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.title = 'KaghazAsaan – Official Document Simplifier';
pres.author = 'Group 12';
pres.company = 'BS Software Engineering, 7th Semester';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const pc = (c) => (SCHEME[c] ? C[c] : c); // scheme colour or hex
const TITLE_BOX = { x: 0.6, y: 0.38, w: 12.13, h: 0.85 };
pres.defineSlideMaster({
  title: 'CONTENT', background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', ...TITLE_BOX, fontSize: 32, bold: true, color: C.text2, valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: 'KaghazAsaan · Group 12', options: { x: 0.6, y: 7.0, w: 5, h: 0.3, fontSize: 10, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.53, h: 0.3, fontSize: 10, color: C.accent6, align: 'right' },
});
pres.defineSlideMaster({ title: 'DARK', background: { color: C.text2 }, objects: [] });

let currentSection = null;
for (const [i, s] of slides.entries()) {
  if (s.section !== currentSection) { pres.addSection({ title: s.section }); currentSection = s.section; }
  const slide = pres.addSlide({ masterName: s.layout, sectionTitle: s.section });
  if (s.title) slide.addText(s.title, { placeholder: 'title' });
  let k = 0;
  for (const e of s.els) {
    const name = `s${i + 1}-${e.type}-${++k}`;
    if (e.type === 'rect') {
      slide.addShape(e.radius ? pres.ShapeType.roundRect : pres.ShapeType.rect, {
        x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: pc(e.fill) },
        line: e.line ? { color: pc(e.line), width: 1 } : { type: 'none' },
        ...(e.radius ? { rectRadius: e.radius } : {}), objectName: name,
      });
    } else if (e.type === 'text') {
      slide.addText(e.text, {
        x: e.x, y: e.y, w: e.w, h: e.h, fontSize: e.size || 16, bold: !!e.bold, italic: !!e.italic,
        color: pc(e.color || 'text1'), align: e.align || 'left', valign: e.valign || 'top', margin: 0,
        ...(e.font === 'Cambria' ? { fontFace: 'Cambria' } : {}), isTextBox: true, objectName: name, fit: 'none',
      });
    } else if (e.type === 'bullets') {
      slide.addText(e.items.map((t, j) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: j < e.items.length - 1, paraSpaceAfter: 10 } })), {
        x: e.x, y: e.y, w: e.w, h: e.h, fontSize: e.size, color: pc(e.color || '1E293B'), valign: 'top', margin: 0, isTextBox: true, objectName: name,
      });
    } else if (e.type === 'image') {
      slide.addImage({ path: e.file, x: e.x, y: e.y, w: e.w, h: e.h, objectName: name, altText: path.basename(e.file, '.png'),
        ...(e.shadow ? { shadow: { type: 'outer', color: '94A3B8', opacity: 0.35, blur: 6, offset: 2, angle: 90 } } : {}) });
      if (e.border) slide.addShape(pres.ShapeType.rect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { type: 'none' }, line: { color: 'CBD5E1', width: 0.75 }, objectName: `${name}-frame` });
    } else if (e.type === 'table') {
      const rows = e.rows.map((r, ri) => r.map((cell, ci) => ({
        text: cell,
        options: ri === 0
          ? { bold: true, color: C.background1, fill: { color: C.accent1 } }
          : { color: ci === 3 ? C.accent1 : C.text1, bold: ci === 3 || ci === 0, fill: { color: ri % 2 ? 'FFFFFF' : 'F1F5F9' } },
      })));
      slide.addTable(rows, { x: e.x, y: e.y, w: e.w, colW: e.colW, fontSize: e.size, border: { type: 'solid', pt: 0.5, color: 'E2E8F0' }, margin: 0.06, valign: 'middle', objectName: name });
    }
  }
  if (s.notes) slide.addNotes(s.notes);
}
const pptxFile = path.join(OUT, 'Presentation.pptx');
await pres.writeFile({ fileName: pptxFile });
const skillDir = process.env.PPTX_SKILL_DIR;
if (skillDir && fs.existsSync(path.join(skillDir, 'scripts', 'apply_theme.js'))) {
  const { applyTheme } = require(path.join(skillDir, 'scripts', 'apply_theme.js'));
  await applyTheme(pptxFile, THEME);
  console.log('theme applied');
} else {
  console.log('NOTE: PPTX_SKILL_DIR not set - theme colours not written');
}
console.log('wrote Presentation.pptx');

// ---------------- renderer 2: HTML -> PDF (same coordinates) ----------------
const PX = 96; // px per inch
const imgUrl = (f) => pathToFileURL(f).href;
const htmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const box = (e) => `left:${e.x * PX}px;top:${e.y * PX}px;width:${e.w * PX}px;height:${e.h * PX}px;`;
const htmlSlides = slides.map((s, i) => {
  const bg = s.layout === 'DARK' ? hex('text2') : 'FFFFFF';
  const parts = [];
  if (s.title) parts.push(`<div class="t" data-check style="${box(TITLE_BOX)}font-size:${32 * 96 / 72}px;font-weight:700;color:#${hex('text2')};display:flex;align-items:center">${htmlEsc(s.title)}</div>`);
  if (s.layout === 'CONTENT') parts.push(`<div class="t" style="left:${0.6 * PX}px;top:${7.0 * PX}px;font-size:${10 * 96 / 72}px;color:#${hex('accent6')}">KaghazAsaan · Group 12</div><div class="t" style="left:${12.2 * PX}px;width:${0.53 * PX}px;text-align:right;top:${7.0 * PX}px;font-size:${10 * 96 / 72}px;color:#${hex('accent6')}">${i + 1}</div>`);
  for (const e of s.els) {
    if (e.type === 'rect') parts.push(`<div class="t" style="${box(e)}background:#${hex(e.fill)};${e.line ? `border:1px solid #${hex(e.line)};` : ''}border-radius:${(e.radius || 0) * PX}px"></div>`);
    else if (e.type === 'text') parts.push(`<div class="t" data-check style="${box(e)}font-size:${(e.size || 16) * 96 / 72}px;font-weight:${e.bold ? 700 : 400};${e.italic ? 'font-style:italic;' : ''}color:#${hex(e.color || 'text1')};text-align:${e.align || 'left'};${e.font === 'Cambria' ? 'font-family:Cambria,serif;' : ''}">${htmlEsc(e.text)}</div>`);
    else if (e.type === 'bullets') parts.push(`<ul class="t" data-check style="${box(e)}font-size:${e.size * 96 / 72}px;color:#${hex(e.color || '1E293B')}">${e.items.map((t) => `<li>${htmlEsc(t)}</li>`).join('')}</ul>`);
    else if (e.type === 'image') parts.push(`<img class="t" src="${imgUrl(e.file)}" style="${box(e)}${e.border ? 'outline:1px solid #CBD5E1;' : ''}${e.shadow ? 'box-shadow:0 2px 6px rgba(148,163,184,.45);' : ''}">`);
    else if (e.type === 'table') {
      const cols = e.colW.map((w) => `<col style="width:${w * PX}px">`).join('');
      parts.push(`<table class="t" data-check style="left:${e.x * PX}px;top:${e.y * PX}px;width:${e.w * PX}px;font-size:${e.size * 96 / 72}px">${cols}${e.rows.map((r, ri) => `<tr>${r.map((c, ci) => ri === 0 ? `<th>${htmlEsc(c)}</th>` : `<td style="${ci === 3 || ci === 0 ? `font-weight:700;` : ''}${ci === 3 ? `color:#${hex('accent1')};` : ''}background:${ri % 2 ? '#fff' : '#F1F5F9'}">${htmlEsc(c)}</td>`).join('')}</tr>`).join('')}</table>`);
    }
  }
  return `<section class="slide" style="background:#${bg}">${parts.join('')}</section>`;
});
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: ${Math.round(W * PX)}px ${Math.round(H * PX)}px; margin: 0; }
html, body { margin: 0; padding: 0; }
body { font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; line-height: 1.2; }
.slide { position: relative; width: ${Math.round(W * PX)}px; height: ${Math.round(H * PX)}px; overflow: hidden; page-break-after: always; }
.t { position: absolute; box-sizing: border-box; margin: 0; }
ul.t { padding-left: 24px; } ul.t li { margin-bottom: 13px; }
table.t { border-collapse: collapse; } table.t th { background:#${hex('accent1')}; color:#fff; text-align:left; }
table.t th, table.t td { border: 0.5pt solid #E2E8F0; padding: 5px 6px; vertical-align: middle; }
</style></head><body>${htmlSlides.join('')}</body></html>`;
const htmlFile = path.join(OUT, 'slides', 'slides.html');
fs.writeFileSync(htmlFile, html);
await page.setViewport({ width: Math.round(W * PX), height: Math.round(H * PX), deviceScaleFactor: 1 });
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle0' });
const overflow = await page.evaluate(() => [...document.querySelectorAll('[data-check]')].map((el) => {
  const slide = [...document.querySelectorAll('.slide')].indexOf(el.closest('.slide')) + 1;
  return el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2 ? `slide ${slide}: "${el.innerText.slice(0, 50)}" (${el.scrollWidth}x${el.scrollHeight} > ${el.clientWidth}x${el.clientHeight})` : null;
}).filter(Boolean));
console.log(overflow.length ? `TEXT OVERFLOW:\n${overflow.join('\n')}` : 'text fit check: OK (no overflow)');
await page.pdf({ path: path.join(OUT, 'Presentation.pdf'), width: `${Math.round(W * PX)}px`, height: `${Math.round(H * PX)}px`, printBackground: true, pageRanges: '' });
for (let i = 0; i < slides.length; i++) {
  await page.evaluate((n) => window.scrollTo(0, n * 720), i);
  await page.screenshot({ path: path.join(GEN, `preview-${String(i + 1).padStart(2, '0')}.png`), clip: { x: 0, y: i * 720, width: 1280, height: 720 } });
}
console.log('wrote Presentation.pdf and previews');
await browser.close();
