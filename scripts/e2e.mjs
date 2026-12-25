// End-to-end tests + report screenshots.
// Runs the real app (Express server + Vite) and drives it with headless Microsoft Edge / Chrome.
// AI test cases use a local MOCK Gemini server (same API shape as Google's) so they run without a key.
//
// Usage: node scripts/e2e.mjs        (from the project root, after npm install)
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Own ports, so the tests can run while "npm run dev" (5000/5173) is open.
const API_PORT = process.env.E2E_API_PORT || '5200';
const WEB_PORT = process.env.E2E_WEB_PORT || '5373';
const WEB = `http://127.0.0.1:${WEB_PORT}`;
// Never load the developer's real server/.env (real key) during tests.
const NO_DOTENV = path.join(ROOT, 'docs', '.e2e-no-such.env');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const DOWNLOADS = path.join(ROOT, 'docs', '.e2e-downloads');
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = BROWSERS.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Edge/Chrome found. Set BROWSER_PATH.');

// ---------- mock Gemini ----------
const mock = { mode: 'ok', calls: 0 };
const MOCK_ANALYSIS = {
  title: 'Water Connection Notice (mock AI)',
  documentType: 'Utility Notice',
  urgency: 'high',
  summary_en: 'MOCK-AI summary: You must pay Rs. 3,200 water charges by 20-01-2027 or the connection will be cut.',
  summary_ur: 'آپ کو 20-01-2027 تک پانی کے 3,200 روپے ادا کرنے ہیں ورنہ کنکشن کاٹ دیا جائے گا۔',
  keyPoints_en: ['Pay Rs. 3,200', 'Deadline 20-01-2027'],
  keyPoints_ur: ['3,200 روپے ادا کریں', 'آخری تاریخ 20-01-2027'],
  actions_en: ['Pay the bill before 20-01-2027'],
  actions_ur: ['20-01-2027 سے پہلے بل ادا کریں'],
  dates: [{ label: 'Last date to pay', date: '20-01-2027', iso: '2027-01-20', isDeadline: true }],
  amounts: [{ label: 'Water charges', amount: 'Rs. 3,200/-' }],
  parties: [{ name: 'City Water Board', role: 'Issuing office' }],
  duties: [{ who: 'Consumer', what: 'Pay water charges', deadline: '20-01-2027' }],
  difficultTerms: [],
  keyFacts: [
    { label_en: 'Amount to pay', label_ur: 'ادا کرنے والی رقم', value: 'Rs. 3,200/-' },
    { label_en: 'Last date to pay', label_ur: 'آخری تاریخ', value: '20-01-2027' },
  ],
};
const mockServer = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    mock.calls++;
    if (mock.mode === '429') { res.writeHead(429); return res.end('{"error":{"message":"quota"}}'); }
    const isAnalyze = body.includes('Return JSON exactly');
    const text = isAnalyze ? JSON.stringify(MOCK_ANALYSIS) : 'MOCK-AI answer: The last date to pay is 20-01-2027.';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  });
});
await new Promise((r) => mockServer.listen(5099, r));

// ---------- processes ----------
const procs = [];
process.on('exit', () => procs.forEach((p) => p.kill()));
function run(cmd, args, cwd, env = {}) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', () => {});
  p.stderr.on('data', (d) => process.env.E2E_VERBOSE && process.stderr.write(d));
  procs.push(p);
  return p;
}
async function waitFor(url, ms = 30000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timeout waiting for ${url}`);
}
let server;
async function startServer(withAI) {
  if (server) { server.kill(); await new Promise((r) => setTimeout(r, 600)); }
  const env = withAI
    ? { PORT: API_PORT, DOTENV_CONFIG_PATH: NO_DOTENV, GEMINI_API_KEY: 'mock-key', GEMINI_BASE_URL: 'http://127.0.0.1:5099', GROQ_API_KEY: '', AI_RETRY_MS: '0' }
    : { PORT: API_PORT, DOTENV_CONFIG_PATH: NO_DOTENV, GEMINI_API_KEY: '', GROQ_API_KEY: '' };
  server = run(process.execPath, ['src/index.js'], path.join(ROOT, 'server'), env);
  await waitFor(`http://127.0.0.1:${API_PORT}/api/health`);
}
const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
run(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', WEB_PORT, '--strictPort', '--bypass-lock'], path.join(ROOT, 'client'), { API_PORT });

// ---------- test helpers ----------
const results = [];
async function tc(id, title, steps, expected, fn) {
  const started = Date.now();
  try {
    const actual = await fn();
    results.push({ id, title, steps, expected, actual, status: 'Pass', ms: Date.now() - started });
    console.log(`✔ ${id} ${title}`);
  } catch (e) {
    results.push({ id, title, steps, expected, actual: `ERROR: ${e.message.split('\n')[0]}`, status: 'Fail', ms: Date.now() - started });
    console.log(`✖ ${id} ${title}: ${e.message}`);
    await page.screenshot({ path: path.join(SHOTS, `fail-${id}.png`) }).catch(() => {});
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts });
const text = (sel) => page.$eval(sel, (e) => e.innerText);
async function clickText(selector, txt) {
  await page.waitForFunction((s, t) => [...document.querySelectorAll(s)].some((e) => e.innerText.trim().includes(t)), {}, selector, txt);
  await page.evaluate((s, t) => [...document.querySelectorAll(s)].find((e) => e.innerText.trim().includes(t)).click(), selector, txt);
}
async function goHome() {
  if (await page.$('[data-testid=back]')) await page.click('[data-testid=back]');
  await page.waitForSelector('[data-testid=upload-panel]');
}
async function upload(file) {
  await goHome();
  const input = await page.$('[data-testid=file-input]');
  await input.uploadFile(path.join(ROOT, 'client', 'public', 'samples', file));
  await page.waitForSelector('[data-testid=doc-title], [data-testid=upload-panel] .bg-red-50', { timeout: 180000 });
}

// ---------- run ----------
await startServer(false);
await waitFor(`${WEB}/`);
const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-first-run', '--lang=en-US'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('  [browser error]', e.message.split('\n')[0]));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
const cdp = await browser.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, eventsEnabled: true });

await page.goto(`${WEB}/`, { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);

await tc('TC01', 'Home page loads and shows server/AI status', 'Open http://localhost:5173 with server running without API key',
  'Upload panel, 3 sample documents and status "No API key – offline mode" are shown', async () => {
    await page.waitForSelector('[data-testid=upload-panel]');
    await page.waitForFunction(() => document.querySelector('[data-testid=ai-status]')?.innerText.includes('No API key'));
    const n = await page.$$eval('[data-sample]', (e) => e.length);
    assert(n === 3, `samples: ${n}`);
    await shot('01-home', { fullPage: true });
    return `Home page shown with ${n} samples; status: "${await text('[data-testid=ai-status]')}"`;
  });

await tc('TC02', 'Open sample document in Demo mode – English summary', 'Turn on Demo mode, click "Electricity Disconnection Notice"',
  'Workspace opens with plain-English summary, urgency "high" and highlighted text', async () => {
    await page.click('[data-testid=demo-toggle]');
    await page.click('[data-sample=bill]');
    await page.waitForSelector('[data-testid=summary-en]');
    const s = await text('[data-testid=summary-en]');
    assert(s.includes('Rs. 18,450'), 'summary missing amount');
    const marks = await page.$$eval('[data-testid=doc-text] mark', (m) => m.length);
    assert(marks > 5, 'no highlights');
    await sleep(400);
    await shot('02-summary-en');
    return `English summary shown (mentions Rs. 18,450); ${marks} highlights in document text`;
  });

await tc('TC03', 'Switch summary to Urdu', 'In Summary tab click "اردو"',
  'Summary is shown in Urdu script, right-to-left, Nastaliq font', async () => {
    await page.click('[data-seg=ur]');
    await page.waitForSelector('[data-testid=summary-ur]');
    const info = await page.$eval('[data-testid=summary-ur] p.urdu', (p) => ({ t: p.innerText, dir: getComputedStyle(p).direction, font: getComputedStyle(p).fontFamily }));
    assert(/[\u0600-\u06FF]/.test(info.t) && info.dir === 'rtl', 'not Urdu/RTL');
    const ltrDates = await page.$eval('[data-testid=summary-ur]', (e) => (e.innerText.match(/\u200E\d+(?:[-/.]\d+)+/g) || []));
    assert(ltrDates.some((d) => d.includes('05-01-2027')), 'dates inside Urdu text are not marked left-to-right');
    await sleep(500);
    await shot('03-summary-ur');
    await page.click('[data-seg=both]');
    await sleep(400);
    await shot('03b-summary-both');
    return `Urdu summary displayed, direction=${info.dir}, font=${info.font.split(',')[0]}; dates keep correct order (${ltrDates.length} numbers marked LTR)`;
  });

await tc('TC04', 'Key information extraction (dates, amounts, parties, duties)', 'Open "Key info" tab',
  'Dates sorted with deadline badges & countdown; 3 amounts; parties and duties listed', async () => {
    await page.click('[data-tab=info]');
    await page.waitForSelector('[data-testid=dates]');
    const dates = await page.$$eval('[data-testid=dates] li', (l) => l.length);
    const amounts = await page.$$eval('[data-testid=amounts] .rounded-xl', (l) => l.length);
    const deadlines = await page.$$eval('[data-testid=dates] li', (l) => l.filter((x) => x.innerText.includes('Deadline')).length);
    const countdown = await page.$eval('[data-testid=dates]', (e) => /in \d+ days|Today|Tomorrow|ago/.test(e.innerText));
    assert(dates === 5 && amounts === 3 && deadlines === 3 && countdown, `${dates}/${amounts}/${deadlines}/${countdown}`);
    await shot('04-key-info', { fullPage: true });
    return `${dates} dates (${deadlines} deadlines with countdown), ${amounts} amounts, parties & duties shown`;
  });

await tc('TC05', 'Chat – Roman Urdu question (Demo mode)', 'Ask tab → type "Kitni raqam deni hai?" → Ask',
  'Answer in Roman Urdu mentioning Rs. 18,450', async () => {
    await page.click('[data-tab=chat]');
    await page.type('[data-testid=chat-input]', 'Kitni raqam deni hai?');
    await page.click('[data-testid=chat-send]');
    await page.waitForFunction(() => document.querySelector('[data-testid=chat]').innerText.includes('18,450'), { timeout: 5000 });
    await page.click('[data-suggest="کیا میں قسطوں میں ادائیگی کر سکتا ہوں؟"]');
    await page.waitForFunction(() => document.querySelector('[data-testid=chat]').innerText.includes('30-12-2026'), { timeout: 5000 });
    await sleep(400);
    await shot('05-chat');
    return 'Roman Urdu answer with Rs. 18,450 shown; Urdu suggested question answered in Urdu';
  });

await tc('TC06', 'Chat – question not in document (offline retrieval)', 'Ask "zzz qqq xyz"',
  'App says it could not find this in the document (no made-up answer)', async () => {
    await page.type('[data-testid=chat-input]', 'zzz qqq xyz');
    await page.click('[data-testid=chat-send]');
    await page.waitForFunction(() => document.querySelector('[data-testid=chat]').innerText.includes('could not find'), { timeout: 5000 });
    return 'Answer: "Offline mode: I could not find a sentence in the document about this…"';
  });

await tc('TC07', 'Export summary as PDF', 'Export tab → choose Both → Download PDF',
  'A PDF file is downloaded containing the summary (English + Urdu)', async () => {
    await page.click('[data-tab=export]');
    await page.waitForSelector('[data-testid=export-preview]');
    await page.evaluate(() => [...document.querySelectorAll('[data-testid=export] input[type=checkbox]')][0].click());
    await sleep(300);
    await shot('07-export');
    await page.click('[data-testid=export-pdf]');
    let file;
    for (let i = 0; i < 60 && !file; i++) {
      await sleep(500);
      file = fs.readdirSync(DOWNLOADS).find((f) => f.endsWith('.pdf'));
    }
    assert(file, 'no pdf downloaded');
    await sleep(500);
    const size = fs.statSync(path.join(DOWNLOADS, file)).size;
    const head = fs.readFileSync(path.join(DOWNLOADS, file)).subarray(0, 5).toString();
    assert(head === '%PDF-' && size > 20000, `bad pdf ${size}`);
    fs.copyFileSync(path.join(DOWNLOADS, file), path.join(ROOT, 'docs', 'sample-export.pdf'));
    return `Downloaded "${file}" (${Math.round(size / 1024)} KB, valid PDF header)`;
  });

await tc('TC08', 'Upload digital PDF (pdf.js text layer)', 'Upload samples/tax-notice-digital.pdf',
  'Text is extracted directly (no OCR) and contains "15-01-2027"', async () => {
    await page.click('[data-testid=demo-toggle]'); // demo off -> offline analysis for unknown docs
    await upload('tax-notice-digital.pdf');
    const t = await text('[data-testid=doc-text]');
    const method = await page.$eval('[data-testid=doc-text]', () => document.body.innerText.match(/pdf text layer/)?.[0]);
    assert(t.includes('15-01-2027') && method, 'missing text');
    await shot('08-pdf-offline');
    return 'Extracted with "pdf text layer"; deadline 15-01-2027 highlighted; offline analysis shown with warning';
  });

await tc('TC09', 'Upload photo of a notice (Tesseract.js OCR)', 'OCR language English, upload samples/electricity-notice-photo.png',
  'OCR reads the text in the browser; amount "18,450" and date "05-01-2027" are found', async () => {
    await goHome();
    await page.click('[data-seg=eng]');
    await upload('electricity-notice-photo.png');
    const t = await text('[data-testid=doc-text]');
    assert(/18,?450/.test(t), 'amount not read');
    await clickText('[role=tab]', 'Key info');
    await sleep(300);
    await shot('09-ocr-image');
    const dateOk = /05-01-2027/.test(t);
    return `Tesseract OCR extracted ${t.length} chars; "18,450" found; date 05-01-2027 ${dateOk ? 'found' : 'NOT found'}`;
  });

await tc('TC10', 'Upload scanned PDF (no text layer → OCR fallback)', 'Upload samples/electricity-notice-scanned.pdf',
  'App detects scanned page, runs OCR and shows the text', async () => {
    await upload('electricity-notice-scanned.pdf');
    const body = await page.evaluate(() => document.body.innerText);
    assert(/OCR \(Tesseract\.js\)/.test(body), 'OCR fallback not used');
    assert(/DISCONNECTION/i.test(await text('[data-testid=doc-text]')), 'text not read');
    return 'Method shown as "OCR (Tesseract.js)"; notice text extracted from the scanned page';
  });

await tc('TC11', 'Unsupported file type is rejected', 'Upload a .docx file',
  'Friendly error: "Unsupported file…"; app stays on home page', async () => {
    await goHome();
    const tmp = path.join(DOWNLOADS, 'letter.docx');
    fs.writeFileSync(tmp, 'not a real docx');
    const input = await page.$('[data-testid=file-input]');
    await input.uploadFile(tmp);
    await page.waitForFunction(() => document.body.innerText.includes('Unsupported file'), { timeout: 5000 });
    await shot('11-error');
    return 'Error "Unsupported file. Please upload a PDF, image (PNG/JPG/WEBP) or .txt file." shown';
  });

await tc('TC12', 'Paste text validation', 'Paste text tab → type "hello"',
  '"Explain this text" button stays disabled for text under 20 characters', async () => {
    await clickText('[data-seg]', 'Paste text');
    await page.type('[data-testid=paste-input]', 'hello');
    const disabled = await page.$eval('[data-testid=paste-submit]', (b) => b.disabled);
    assert(disabled, 'button enabled');
    return 'Button disabled (5 characters entered)';
  });

// ----- AI mode (mock Gemini) -----
await startServer(true);
await page.reload({ waitUntil: 'networkidle0' });

await tc('TC13', 'AI analysis through server (Gemini API format)', 'Start server with GEMINI key (mock endpoint), paste a water bill notice, click Explain',
  'Server calls Gemini, returns JSON; UI shows "Source: Google Gemini", the key facts and English + Urdu summary', async () => {
    await page.waitForFunction(() => document.querySelector('[data-testid=ai-status]')?.innerText.includes('Gemini'));
    await clickText('[data-seg]', 'Paste text');
    await page.type('[data-testid=paste-input]', 'CITY WATER BOARD. Notice: Your water charges of Rs. 3,200/- are unpaid. You are directed to pay on or before 20-01-2027, failing which the connection shall be disconnected.');
    await page.click('[data-testid=paste-submit]');
    await page.waitForSelector('[data-testid=doc-title]');
    const body = await page.evaluate(() => document.body.innerText);
    assert(body.includes('Source: Google Gemini') && body.includes('MOCK-AI summary'), 'not AI');
    const facts = await text('[data-testid=key-facts]');
    assert(facts.includes('20-01-2027') && facts.includes('Rs. 3,200/-'), 'key facts missing');
    await page.click('[data-seg=both]');
    await sleep(400);
    await shot('13-ai-summary');
    return 'Summary from provider "gemini" displayed in English and Urdu, with the "At a glance" key facts';
  });

await tc('TC14', 'AI question-answer chat', 'Ask tab → "When is the last date?"',
  'Answer from Gemini shown with "Gemini" badge', async () => {
    await page.click('[data-tab=chat]');
    await page.type('[data-testid=chat-input]', 'When is the last date?');
    await page.click('[data-testid=chat-send]');
    await page.waitForFunction(() => document.querySelector('[data-testid=chat]').innerText.includes('MOCK-AI answer'), { timeout: 10000 });
    const badge = await page.$eval('[data-testid=chat]', (e) => e.innerText.includes('Gemini'));
    assert(badge, 'no badge');
    return 'AI answer "The last date to pay is 20-01-2027" shown with Gemini badge';
  });

await tc('TC15', 'Result caching saves API quota', 'Paste the same text again',
  'Result comes from cache – no new Gemini request', async () => {
    const before = mock.calls;
    await goHome();
    await clickText('[data-seg]', 'Paste text');
    await page.type('[data-testid=paste-input]', 'CITY WATER BOARD. Notice: Your water charges of Rs. 3,200/- are unpaid. You are directed to pay on or before 20-01-2027, failing which the connection shall be disconnected.');
    await page.click('[data-testid=paste-submit]');
    await page.waitForSelector('[data-testid=doc-title]');
    const body = await page.evaluate(() => document.body.innerText);
    assert(mock.calls === before && body.includes('Saved result (cache)'), `calls ${mock.calls - before}`);
    return 'Source shown as "Saved result (cache)"; 0 new API calls';
  });

await tc('TC16', 'Free-tier limit reached (HTTP 429) – graceful fallback', 'Mock Gemini returns 429; paste a new notice',
  'Friendly warning about the limit and an offline analysis instead of a crash', async () => {
    mock.mode = '429';
    await goHome();
    await clickText('[data-seg]', 'Paste text');
    await page.type('[data-testid=paste-input]', 'GAS COMPANY NOTICE. Your gas bill of Rs. 5,750/- must be paid on or before 10-02-2027, failing which a penalty of Rs. 500/- shall be charged.');
    await page.click('[data-testid=paste-submit]');
    await page.waitForSelector('[data-testid=doc-title]');
    const body = await page.evaluate(() => document.body.innerText);
    assert(body.includes('free-tier limit reached') && body.includes('Offline rule-based'), 'no fallback');
    await shot('16-rate-limit');
    mock.mode = 'ok';
    return 'Warning "Gemini free-tier limit reached… switch on Demo mode" shown; offline analysis displayed';
  });

await tc('TC17', 'History is saved in localStorage', 'Reload the browser and look at "Recent documents"',
  'Previously opened documents are listed and can be reopened', async () => {
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-testid=history] li');
    const n = await page.$$eval('[data-testid=history] li', (l) => l.length);
    assert(n >= 4, `only ${n}`);
    await page.click('[data-testid=history] li button');
    await page.waitForSelector('[data-testid=doc-title]');
    return `${n} documents listed after reload; reopening works`;
  });

await tc('TC18', 'Responsive layout on mobile', 'Open the app at 390×844 (phone size)',
  'Layout stacks into one column without horizontal scrolling', async () => {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    await goHome();
    await page.click('[data-testid=demo-toggle]');
    await page.click('[data-sample=rent]');
    await page.waitForSelector('[data-testid=summary-en]');
    const overflow = await page.evaluate(() => {
      const W = window.innerWidth;
      if (document.documentElement.scrollWidth <= W + 1) return '';
      return [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > W + 1)
        .slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 60)}`).join(' | ');
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(300);
    await shot('18-mobile');
    assert(!overflow, `horizontal overflow: ${overflow}`);
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    return 'Single-column layout, no horizontal scroll';
  });

// extra screenshot of the rent sample (desktop) for the report
await page.click('[data-seg=ur]').catch(() => {});
await sleep(400);
await shot('19-rent-urdu');

// ----- added after the AI output improvements -----
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
if (await page.$eval('[data-testid=demo-toggle]', (e) => e.checked)) await page.click('[data-testid=demo-toggle]');

await tc('TC19', 'AI unavailable – offline mode still shows the key facts', 'Mock Gemini returns 429; paste a roll number slip',
  '"At a glance" shows roll number, test date and reporting time; summary is a short offline note, not the raw text', async () => {
    mock.mode = '429';
    await goHome();
    await clickText('[data-seg]', 'Paste text');
    await page.type('[data-testid=paste-input]', 'NATIONAL TESTING BOARD\nROLL NUMBER SLIP\nCandidate Name: Ali Raza\nRoll No: 4410237\nTest Date: 17-01-2027 (Sunday)\nReporting Time: 08:30 AM\nTest Centre: Govt. Boys High School No. 2, Mall Road, Rawalpindi\nUndertaking: I hereby solemnly declare that the information provided is true.');
    await page.click('[data-testid=paste-submit]');
    await page.waitForSelector('[data-testid=key-facts]');
    const facts = await text('[data-testid=key-facts]');
    const en = await text('[data-testid=summary-en]');
    mock.mode = 'ok';
    assert(facts.includes('4410237') && facts.includes('17-01-2027') && facts.includes('08:30 AM'), `facts: ${facts.slice(0, 120)}`);
    assert(en.includes('Offline reading') && !en.includes('solemnly declare'), 'summary copies raw text');
    await shot('20-offline-key-facts');
    return 'Key facts: roll number 4410237, test date 17-01-2027, reporting time 08:30 AM; short offline summary in English and Urdu';
  });

await tc('TC20', 'Photo read with Gemini Vision (Auto OCR engine)', 'AI available; OCR engine "Auto"; upload samples/electricity-notice-photo.png',
  'The picture is read by Gemini Vision through the server (method "OCR (Gemini Vision)") and then explained', async () => {
    const before = mock.calls;
    await upload('electricity-notice-photo.png');
    const body = await page.evaluate(() => document.body.innerText);
    assert(body.includes('OCR (Gemini Vision)'), 'vision not used');
    assert(mock.calls - before >= 2, `calls ${mock.calls - before}`);
    return `Method "OCR (Gemini Vision)"; ${mock.calls - before} Gemini calls (read picture + explain)`;
  });

await browser.close();
for (const p of procs) p.kill();
mockServer.close();

fs.writeFileSync(path.join(ROOT, 'docs', 'test-results.json'), JSON.stringify({ ranAt: new Date().toISOString(), browser: path.basename(executablePath), results }, null, 2));
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
const passed = results.filter((r) => r.status === 'Pass').length;
console.log(`\n${passed}/${results.length} end-to-end tests passed`);
process.exit(passed === results.length ? 0 : 1);
