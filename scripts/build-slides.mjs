// Builds the presentation from ONE slide spec:
//   docs/Presentation.pptx  (the presentation: editable PowerPoint, theme + layouts + sections + speaker notes)
//   docs/slides/generated/  (HTML/PDF copy and preview images, only for checking the layout; not committed)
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
  notes: 'Presenter: M. Faran Ishfaq. Say: "KaghazAsaan means paper made easy. You upload any official paper, like a bill or a roll number slip, and the app tells you the important things in simple English and simple Urdu." It is free. It is for understanding only, not legal advice.',
  els: [
    IMG(logoPng, 0.8, 1.15, 1.05, 1.05, { border: false, shadow: false }),
    T(0.8, 2.35, 7.2, 1.0, 'KaghazAsaan', { size: 54, bold: true, color: 'FFFFFF', font: 'head' }),
    await urdu('کاغذ آسان', 0.8, 3.3, 0.95, 'A7F3D0'),
    T(0.8, 4.35, 7.0, 0.95, 'Upload any official paper. Understand it in simple English and Urdu.', { size: 22, color: 'FFFFFF' }),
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
  layout: 'CONTENT', section: 'Introduction', title: 'Official papers are hard to understand',
  notes: 'Presenter: M. Faran Ishfaq. Many people cannot read difficult English. The last date and the amount are hidden in long sentences. If you miss the date, you pay a fine or your gas or electricity is cut. On the right: the same sentence before and after our app.',
  els: [
    ...(await Promise.all([
      ['Scale', 'Difficult words', 'Words like "hereinafter" and "failing which".'],
      ['CalendarClock', 'Hidden dates and money', 'The last date and the amount are lost in long sentences.'],
      ['TriangleAlert', 'Mistakes cost money', 'Miss the date and you pay a fine, or your supply is cut.'],
    ].map(async ([ic, h, t], i) => [
      R(0.6, 1.45 + i * 1.75, 5.7, 1.5, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, 0.85, 1.72 + i * 1.75)),
      T(1.7, 1.66 + i * 1.75, 4.4, 0.42, h, { size: 18, bold: true, color: 'text2' }),
      T(1.7, 2.08 + i * 1.75, 4.4, 0.72, t, { size: 15, color: '334155' }),
    ]))).flat(),
    T(6.85, 1.45, 5.9, 0.36, 'BEFORE — what the paper says', { size: 12, bold: true, color: 'accent6' }),
    R(6.85, 1.85, 5.9, 1.75, 'F1F5F9', { radius: 0.12 }),
    T(7.1, 2.0, 5.4, 1.45, '"You are hereby directed to clear the aforesaid outstanding amount on or before 05-01-2027, failing which the electricity supply to your premises shall be disconnected without any further notice."', { size: 15, italic: true, color: '334155', font: 'Cambria' }),
    T(6.85, 3.85, 5.9, 0.36, 'AFTER — what our app says', { size: 12, bold: true, color: 'accent1' }),
    R(6.85, 4.25, 5.9, 2.25, 'background2', { radius: 0.12, line: 'A7F3D0' }),
    T(7.1, 4.4, 5.4, 0.85, 'Pay Rs. 18,450 by 5 January 2027, or your electricity will be cut.', { size: 18, bold: true, color: 'text2' }),
    await urdu('5 جنوری 2027 تک 18,450 روپے ادا کریں، ورنہ بجلی کاٹ دی جائے گی۔', 12.5, 5.4, 0.72, 'text2', { alignRight: true, maxW: 5.4 }),
  ],
});

// 3 — Solution
add({
  layout: 'CONTENT', section: 'Solution', title: 'What our app does, in 5 steps',
  notes: 'Presenter: Haleema Niaz. Read the five steps from left to right. These are the five modules asked in the project brief. Then the three boxes: two languages, free, and safe.',
  els: [
    ...(await Promise.all([
      ['ScanText', 'Upload', 'PDF, photo or text'],
      ['Sparkles', 'Explain', 'Short, easy English and Urdu'],
      ['CalendarClock', 'Key info', 'Dates, money, who does what'],
      ['MessageCircle', 'Ask', 'In Urdu, Roman Urdu or English'],
      ['FileDown', 'Save', 'Download as PDF'],
    ].map(async ([ic, h, t], i) => {
      const x = 0.6 + i * 2.5;
      return [
        ...(await iconTile(ic, x + 0.74, 1.6, 0.85)),
        T(x, 1.32, 0.5, 0.4, String(i + 1), { size: 14, bold: true, color: 'accent2' }),
        T(x, 2.6, 2.3, 0.45, h, { size: 20, bold: true, color: 'text2', align: 'center' }),
        T(x, 3.05, 2.3, 0.7, t, { size: 15, color: '334155', align: 'center' }),
        ...(i < 4 ? [T(x + 2.17, 1.78, 0.45, 0.5, '→', { size: 26, color: 'accent6', align: 'center' })] : []),
      ];
    }))).flat(),
    ...(await Promise.all([
      ['Languages', 'Two languages', 'Every answer in English and in Urdu.'],
      ['Wallet', 'Free', 'Only free tools. No credit card.'],
      ['ShieldCheck', 'Safe', 'The secret AI key stays on our server, never in the browser.'],
    ].map(async ([ic, h, t], i) => {
      const x = 0.6 + i * 4.1;
      return [
        R(x, 4.35, 3.85, 2.15, 'background2', { radius: 0.12 }),
        ...(await iconTile(ic, x + 0.25, 4.6, 0.55)),
        T(x + 0.95, 4.62, 2.7, 0.45, h, { size: 18, bold: true, color: 'text2' }),
        T(x + 0.25, 5.3, 3.4, 1.05, t, { size: 15, color: '334155' }),
      ];
    }))).flat(),
  ],
});

// 4 — Example: roll number slip
add({
  layout: 'CONTENT', section: 'Solution', title: 'Example 1: a roll number slip',
  notes: 'Presenter: Haleema Niaz. This is a real result from our app with a test roll number slip. The "At a glance" box shows only what the student needs: roll number, test date, reporting time, test time and centre. Under it there is one short paragraph in English and one in Urdu. Unneeded text, like the long declaration, is skipped.',
  els: [
    ...(await iconTile('ClipboardList', 0.6, 1.45, 0.62)),
    T(1.4, 1.5, 4.9, 0.5, 'The main facts come first', { size: 20, bold: true, color: 'accent1' }),
    B(0.6, 2.35, 5.3, 4.3, [
      'Roll number',
      'Test date and reporting time',
      'Test time',
      'Test centre address',
      'Then one short paragraph in English and in Urdu',
    ], { size: 17 }),
    fit(asset('slip-glance'), 6.3, 1.35, 6.43, 5.45, { align: 'right' }),
  ],
});

// 5 — Example: bill
add({
  layout: 'CONTENT', section: 'Solution', title: 'Example 2: a gas or electricity bill',
  notes: 'Presenter: Haleema Niaz. A real result for a test gas bill. The app says what kind of bill it is, the due date, how much to pay before the due date, and how much after it (with the fine). The same works for electricity bills, fee challans and notices.',
  els: [
    ...(await iconTile('Receipt', 0.6, 1.45, 0.62)),
    T(1.4, 1.5, 4.9, 0.5, 'Pay on time, pay less', { size: 20, bold: true, color: 'accent1' }),
    B(0.6, 2.35, 5.3, 4.3, [
      'Which bill it is (gas, electricity …)',
      'Due date: 12-01-2027',
      'Pay before the due date: Rs. 4,860',
      'Pay after the due date: Rs. 5,346 (fine Rs. 486)',
      'Works for challans and notices too',
    ], { size: 17 }),
    fit(asset('bill-glance'), 6.3, 1.35, 6.43, 5.45, { align: 'right' }),
  ],
});

// 6 — Architecture
add({
  layout: 'CONTENT', section: 'Design', title: 'How it works: three parts',
  notes: 'Presenter: M. Faran Ishfaq. Part 1 is the browser: the screen, reading PDFs and photos, making the PDF. Part 2 is our small server: it keeps the secret key and talks to the AI. Part 3 is the free Google Gemini AI; Groq is the backup. Only the text of the paper goes to the AI.',
  els: [
    fit(path.join(OUT, 'diagrams', 'architecture.png'), 0.6, 1.3, 8.6, 5.5, { align: 'left', shadow: false }),
    B(9.5, 1.4, 3.25, 5.3, [
      'Browser: the screen you use. It reads PDFs and photos.',
      'Our server: keeps the secret key and talks to the AI.',
      'AI: Google Gemini (free). Groq is the backup.',
      'Only the text of the paper is sent to the AI.',
    ], { size: 15 }),
  ],
});

// 7 — Use cases
add({
  layout: 'CONTENT', section: 'Design', title: 'Who uses it and what they can do',
  notes: 'Presenter: Fatima tu Zahra. The user is anyone with an official paper. Upload always includes reading the text (include). Listening, reminders and voice questions are extra options (extend). The AI and the OCR tools are the helper systems.',
  els: [
    fit(path.join(OUT, 'diagrams', 'use-case.png'), 0.6, 1.3, 7.9, 5.5, { align: 'left', shadow: false }),
    B(8.85, 1.4, 3.9, 5.3, [
      'User: anyone with an official paper (student, tenant, bill payer)',
      'Main tasks: upload, read the summary, see key info, ask, save PDF',
      'Extra options: listen, set a reminder, ask by voice',
      'Helpers: the AI and the text reader (OCR)',
    ], { size: 15 }),
  ],
});

// 8..12 — modules
async function moduleSlide(n, title, icon, heading, bullets, img, notes, imgW = 6.3) {
  add({
    layout: 'CONTENT', section: 'Modules', title, notes,
    els: [
      ...(await iconTile(icon, 0.6, 1.45, 0.62)),
      T(1.4, 1.5, 4.9, 0.5, `Module ${n} · ${heading}`, { size: 18, bold: true, color: 'accent1' }),
      B(0.6, 2.3, 12.73 - imgW - 1.35, 4.4, bullets, { size: 17 }),
      fit(img, 13.33 - 0.6 - imgW, 1.35, imgW, 5.45, { align: 'right' }),
    ],
  });
}
await moduleSlide(1, 'Upload a PDF, a photo or text', 'ScanText', 'Upload and read', [
  'PDF with text: read directly, very fast',
  'Photo or scanned page: Gemini Vision reads it',
  'No AI key? Tesseract reads it in the browser',
  'You can fix the text and check again',
], asset('slip-workspace'), 'Presenter: Haleema Niaz. Demo: upload a photo of a roll number slip. On the left you see the text the app read, with dates and names coloured. If a PDF page has almost no text, it is a scan, so the app reads it like a photo.', 7.0);
await moduleSlide(2, 'A short explanation in English and Urdu', 'Sparkles', 'Simple summary', [
  'First it finds what kind of paper it is',
  'Main facts in an "At a glance" box',
  'One short paragraph in easy English and Urdu',
  'Buttons: English, Urdu or Both, and Listen',
], asset('summary-ur'), 'Presenter: Fatima tu Zahra. Switch between English, Urdu and Both. The AI must answer in a fixed format (JSON), so the screen always looks the same. Urdu is shown right-to-left, and dates are never reversed.', 5.5);
await moduleSlide(3, 'All dates and amounts in one place', 'CalendarClock', 'Key information', [
  'Dates on a timeline with "days left"',
  'Add a reminder to your calendar',
  'Amounts, people and who must do what',
  'Our own checker double-checks the AI',
], asset('keyinfo'), 'Presenter: Fatima tu Zahra. Open the Key info tab. Show "in 11 days". The last row comes from our own pattern checker (extract.js), not from the AI, so we can compare.', 4.45);
await moduleSlide(4, 'Ask anything about your paper', 'MessageCircle', 'Questions and answers', [
  'Ask in Urdu, Roman Urdu or English',
  'Answers come only from your paper',
  'If it is not in the paper, it says so',
  'You can also speak your question',
], asset('chat'), 'Presenter: Iqra Arooj. Ask "Kitni raqam deni hai?" live. Then ask something that is not in the paper, to show the app does not make up answers.', 5.5);
await moduleSlide(5, 'Save and share as a PDF', 'FileDown', 'Export PDF', [
  'One click makes an A4 PDF',
  'English, Urdu or both',
  'Also: text file and print',
  'Every page says "not legal advice"',
], asset('export'), 'Presenter: Iqra Arooj. Click Download PDF and open the file. Urdu letters are drawn by the browser so they join correctly.', 5.5);

// 13 — Reliability
add({
  layout: 'CONTENT', section: 'Quality', title: 'It still works when the AI is not available',
  notes: 'Presenter: M. Faran Ishfaq. Free AI has daily limits. So the app tries in order: Gemini, then Groq, then a saved result, then Demo mode, then offline reading. Offline reading still finds the roll number, due date and amount. The user always gets an answer and a clear message.',
  els: [
    ...(await Promise.all([
      ['Sparkles', 'Gemini', 'main AI', 'accent1'],
      ['Bot', 'Groq', 'backup AI', 'accent3'],
      ['Database', 'Saved result', 'same paper, no new call', 'accent6'],
      ['FlaskConical', 'Demo mode', 'ready-made examples', 'accent4'],
      ['WifiOff', 'Offline', 'finds dates and amounts', 'accent2'],
    ].map(async ([ic, h, t, c], i) => {
      const x = 0.6 + i * 2.5;
      return [
        R(x, 1.45, 2.2, 2.2, 'FFFFFF', { radius: 0.14, line: 'CBD5E1' }),
        ...(await iconTile(ic, x + 0.78, 1.65, 0.64, c)),
        T(x + 0.1, 2.42, 2.0, 0.45, h, { size: 18, bold: true, color: 'text2', align: 'center' }),
        T(x + 0.1, 2.88, 2.0, 0.65, t, { size: 14, color: '475569', align: 'center' }),
        ...(i < 4 ? [T(x + 2.17, 2.2, 0.36, 0.5, '→', { size: 24, color: 'accent6', align: 'center' })] : []),
      ];
    }))).flat(),
    R(0.6, 4.05, 5.95, 2.6, 'background2', { radius: 0.12 }),
    ...(await iconTile('KeyRound', 0.85, 4.3, 0.55)),
    T(1.55, 4.32, 4.8, 0.45, 'The key stays secret', { size: 18, bold: true, color: 'text2' }),
    B(0.85, 5.0, 5.5, 1.55, ['Key only in server/.env (not on GitHub)', 'We share .env.example instead', 'The browser never sees the key'], { size: 15 }),
    R(6.8, 4.05, 5.95, 2.6, 'background2', { radius: 0.12 }),
    ...(await iconTile('TriangleAlert', 7.05, 4.3, 0.55, 'accent2')),
    T(7.75, 4.32, 4.8, 0.45, 'Clear messages, no crash', { size: 18, bold: true, color: 'text2' }),
    B(7.05, 5.0, 5.5, 1.55, ['Limit reached: says so and uses the backup', 'Wrong key or no internet: clear message', 'Hindi letters in Urdu are fixed'], { size: 15 }),
  ],
});

// 14 — Testing
const e2e = JSON.parse(fs.readFileSync(path.join(OUT, 'test-results.json'), 'utf8'));
const e2ePass = e2e.results.filter((r) => r.status === 'Pass').length;
const unitCount = (fs.readFileSync(path.join(OUT, 'TEST_CASES.md'), 'utf8').match(/^\| U\d+ /gm) || []).length;
const unitPass = (fs.readFileSync(path.join(OUT, 'TEST_CASES.md'), 'utf8').match(/^\| U\d+ .*\| Pass \|$/gm) || []).length;
const SIMPLE = {
  TC03: 'Change the summary to Urdu',
  TC09: 'Upload a photo of a notice and read its text',
  TC13: 'Get the simple explanation from the AI',
  TC16: 'Free AI limit is finished: the app still gives an answer',
  TC19: 'No AI at all: roll number, date and time are still shown',
  TC20: 'Read a photo with Gemini Vision',
};
const pick = ['TC03', 'TC09', 'TC13', 'TC16', 'TC19', 'TC20'].map((id) => e2e.results.find((r) => r.id === id));
add({
  layout: 'CONTENT', section: 'Quality', title: 'We tested everything, and all tests pass',
  notes: `Presenter: Iqra Arooj. "npm test" runs the small tests. "npm run test:e2e" opens the real app in a hidden browser and clicks like a user. AI tests use a fake Gemini server, so no free limit is used. We also tried 7 real-style papers (roll slip, bills, notice, challan, bank letter) with the real AI: all main facts were right.`,
  els: [
    ...[[`${e2ePass}/${e2e.results.length}`, 'full app tests passed'], [`${unitPass}/${unitCount}`, 'small code tests passed'], ['7', 'real-style papers checked']].flatMap(([v, l], i) => [
      R(0.6 + i * 4.1, 1.4, 3.85, 1.55, 'background2', { radius: 0.12 }),
      T(0.6 + i * 4.1, 1.5, 3.85, 0.85, v, { size: 40, bold: true, color: 'accent1', align: 'center' }),
      T(0.6 + i * 4.1, 2.35, 3.85, 0.45, l, { size: 15, color: '334155', align: 'center' }),
    ]),
    { type: 'table', x: 0.6, y: 3.25, w: 12.13, colW: [1.1, 9.83, 1.2], size: 14,
      rows: [['ID', 'What we tested', 'Result'], ...pick.map((r) => [r.id, SIMPLE[r.id] || r.title, r.status])] },
  ],
});

// 15 — Tech stack
add({
  layout: 'CONTENT', section: 'Quality', title: 'Built only with free tools',
  notes: 'Presenter: Iqra Arooj. Everything is free: Gemini and Groq free plans and open-source libraries. No credit card was used.',
  els: (await Promise.all([
    ['Code', 'React + Tailwind', 'the screens'],
    ['Server', 'Node.js + Express', 'our small server'],
    ['Sparkles', 'Google Gemini', 'the AI (free)'],
    ['Bot', 'Groq', 'backup AI (free)'],
    ['ScanText', 'Tesseract.js', 'reads photos'],
    ['FileText', 'pdf.js', 'reads PDFs'],
    ['FileDown', 'jsPDF', 'makes the PDF'],
    ['Volume2', 'Web Speech', 'reads aloud, voice input'],
  ].map(async ([ic, h, t], i) => {
    const x = 0.6 + (i % 4) * 3.1, y = 1.45 + Math.floor(i / 4) * 2.65;
    return [
      R(x, y, 2.85, 2.35, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, x + 0.25, y + 0.28, 0.62)),
      T(x + 0.25, y + 1.05, 2.45, 0.5, h, { size: 18, bold: true, color: 'text2' }),
      T(x + 0.25, y + 1.55, 2.45, 0.6, t, { size: 15, color: '334155' }),
    ];
  }))).flat(),
});

// 16 — Limitations / future
add({
  layout: 'CONTENT', section: 'Wrap-up', title: 'What it cannot do yet, and our next steps',
  notes: 'Presenter: Fatima tu Zahra. Be honest: AI can be wrong, so always check the paper. Free plans have limits. Bad photos are hard to read. Next: AI that works without internet, better Urdu reading, a mobile app with reminders.',
  els: [
    R(0.6, 1.45, 5.95, 5.2, 'F1F5F9', { radius: 0.12 }),
    ...(await iconTile('TriangleAlert', 0.85, 1.7, 0.55, 'accent2')),
    T(1.55, 1.72, 4.8, 0.45, 'Limits', { size: 20, bold: true, color: 'text1' }),
    B(0.85, 2.45, 5.5, 4.05, ['AI can make mistakes: not legal advice', 'Free AI has a daily limit', 'Needs internet for the AI', 'Blurred or handwritten photos are hard', 'Very long papers: first 15 pages only'], { size: 16 }),
    R(6.8, 1.45, 5.95, 5.2, 'background2', { radius: 0.12 }),
    ...(await iconTile('Rocket', 7.05, 1.7, 0.55)),
    T(7.75, 1.72, 4.8, 0.45, 'Next steps', { size: 20, bold: true, color: 'text2' }),
    B(7.05, 2.45, 5.5, 4.05, ['AI that works without internet', 'Better reading of Urdu and handwriting', 'Help to write a reply letter', 'Mobile app with camera and reminders', 'More languages: Sindhi, Punjabi, Pashto'], { size: 16 }),
  ],
});

// 17 — Team
add({
  layout: 'CONTENT', section: 'Wrap-up', title: 'Who did what',
  notes: 'Each member says one sentence about their own part. Everyone should be able to explain any part (viva).',
  els: (await Promise.all([
    ['Users', 'M. Faran Ishfaq', '41000', 'Group lead · server · Gemini and Groq · backup and saved results · GitHub'],
    ['ScanText', 'Haleema Niaz', '41037', 'Module 1: upload and reading PDFs and photos · test files'],
    ['Languages', 'Fatima tu Zahra', '40986', 'Modules 2 and 3: English/Urdu summary and key info · SRS and diagrams'],
    ['FileDown', 'Iqra Arooj', '40998', 'Modules 4 and 5: chat, voice and PDF export · tests · report and slides'],
  ].map(async ([ic, n, r, t], i) => {
    const x = 0.6 + (i % 2) * 6.2, y = 1.45 + Math.floor(i / 2) * 2.65;
    return [
      R(x, y, 5.93, 2.35, 'background2', { radius: 0.12 }),
      ...(await iconTile(ic, x + 0.28, y + 0.3, 0.7)),
      T(x + 1.2, y + 0.3, 4.5, 0.45, n, { size: 20, bold: true, color: 'text2' }),
      T(x + 1.2, y + 0.75, 4.5, 0.35, `Roll No. ${r}`, { size: 14, color: 'accent1' }),
      T(x + 0.28, y + 1.25, 5.4, 0.95, t, { size: 15, color: '334155' }),
    ];
  }))).flat(),
});

// 18 — Thanks
add({
  layout: 'DARK', section: 'Wrap-up',
  notes: 'Thank the teachers and ask for questions. Keep the app open for a live demo. If the internet or the AI limit fails, turn on Demo mode.',
  els: [
    IMG(logoPng, 0.8, 1.2, 0.95, 0.95, { border: false, shadow: false }),
    T(0.8, 2.35, 8, 1.1, 'Thank you! Any questions?', { size: 48, bold: true, color: 'FFFFFF', font: 'head' }),
    await urdu('شکریہ! کوئی سوال؟', 0.8, 3.45, 0.95, 'A7F3D0'),
    R(0.8, 4.75, 8.2, 1.55, '065F46', { radius: 0.14 }),
    T(1.1, 4.9, 7.7, 0.45, GITHUB, { size: 20, bold: true, color: 'FFFFFF' }),
    T(1.1, 5.4, 7.7, 0.75, 'To run: npm install  →  put a free Gemini key in server/.env  →  npm run dev', { size: 15, color: 'D1FAE5' }),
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
const htmlFile = path.join(GEN, 'slides.html');
fs.writeFileSync(htmlFile, html);
await page.setViewport({ width: Math.round(W * PX), height: Math.round(H * PX), deviceScaleFactor: 1 });
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle0' });
const overflow = await page.evaluate(() => [...document.querySelectorAll('[data-check]')].map((el) => {
  const slide = [...document.querySelectorAll('.slide')].indexOf(el.closest('.slide')) + 1;
  return el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2 ? `slide ${slide}: "${el.innerText.slice(0, 50)}" (${el.scrollWidth}x${el.scrollHeight} > ${el.clientWidth}x${el.clientHeight})` : null;
}).filter(Boolean));
console.log(overflow.length ? `TEXT OVERFLOW:\n${overflow.join('\n')}` : 'text fit check: OK (no overflow)');
await page.pdf({ path: path.join(GEN, 'slides-preview.pdf'), width: `${Math.round(W * PX)}px`, height: `${Math.round(H * PX)}px`, printBackground: true, pageRanges: '' });
for (let i = 0; i < slides.length; i++) {
  await page.evaluate((n) => window.scrollTo(0, n * 720), i);
  await page.screenshot({ path: path.join(GEN, `preview-${String(i + 1).padStart(2, '0')}.png`), clip: { x: 0, y: i * 720, width: 1280, height: 720 } });
}
console.log('wrote preview PDF and images in docs/slides/generated');
await browser.close();
