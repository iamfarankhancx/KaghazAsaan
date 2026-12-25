// Builds the documentation from real project data:
//   docs/TEST_CASES.md   (from docs/test-results.json + unit test runs)
//   docs/SRS.pdf         (from docs/SRS.md)
//   docs/Report.pdf      (project report with diagrams, screenshots and test results)
// (report.html / srs.html are made only for printing and deleted afterwards)
// Usage: npm run docs   (run `npm run test:e2e` first to refresh results and screenshots)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
const GITHUB = 'https://github.com/iamfarankhancx/KaghazAsaan';
const executablePath = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => fs.existsSync(p));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const font = (f) => pathToFileURL(path.join(ROOT, 'node_modules', '@fontsource', f)).href;

// ---------- 1. unit tests ----------
function run(cmd, cwd) {
  try { return execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); }
}
const clientOut = run('npx vitest run --reporter=verbose', path.join(ROOT, 'client'));
const serverOut = run('node --test --test-reporter=spec "test/*.test.js"', path.join(ROOT, 'server'));
const unit = [];
for (const line of clientOut.split('\n')) {
  const m = line.match(/^\s*([✓×✗])\s+src\/lib\/__tests__\/(\S+)\s+>\s+(.+?)(?:\s+\d+ms)?\s*$/);
  if (m) unit.push({ suite: `client · ${m[2]}`, name: m[3].replace(/ > /g, ' › '), pass: m[1] === '✓' });
}
for (const line of serverOut.split('\n')) {
  const m = line.match(/^\s*([✔✖])\s+(.+?)\s+\([\d.]+ms\)\s*$/);
  if (m && !/^tests? /.test(m[2])) unit.push({ suite: 'server · api.test.js', name: m[2], pass: m[1] === '✔' });
}
const e2e = JSON.parse(fs.readFileSync(path.join(DOCS, 'test-results.json'), 'utf8'));
e2e.browser = /edge/i.test(e2e.browser) ? 'Microsoft Edge' : /chrome/i.test(e2e.browser) ? 'Google Chrome' : e2e.browser;
const e2ePass = e2e.results.filter((r) => r.status === 'Pass').length;
const unitPass = unit.filter((u) => u.pass).length;
console.log(`unit: ${unitPass}/${unit.length}  e2e: ${e2ePass}/${e2e.results.length}`);

// ---------- 2. TEST_CASES.md ----------
const md = [
  '# Test Cases – KaghazAsaan',
  '',
  `End-to-end tests were executed automatically on **${new Date(e2e.ranAt).toLocaleString('en-GB')}** in headless **${e2e.browser.replace('.exe', '')}** with \`npm run test:e2e\`.`,
  'AI test cases (TC13–TC16, TC19, TC20) use a local mock server that answers exactly like the Google Gemini API, so they run without a key or quota.',
  '',
  `**Result: ${e2ePass}/${e2e.results.length} end-to-end test cases passed · ${unitPass}/${unit.length} unit tests passed.**`,
  '',
  '| ID | Test case | Steps | Expected result | Actual result | Pass/Fail |',
  '|---|---|---|---|---|---|',
  ...e2e.results.map((r) => `| ${r.id} | ${r.title} | ${r.steps} | ${r.expected} | ${r.actual.replace(/\|/g, '/')} | **${r.status}** |`),
  '',
  '## Unit tests',
  '',
  '| # | Suite | Test | Result |',
  '|---|---|---|---|',
  ...unit.map((u, i) => `| U${String(i + 1).padStart(2, '0')} | ${u.suite} | ${u.name} | ${u.pass ? 'Pass' : 'Fail'} |`),
  '',
].join('\n');
fs.writeFileSync(path.join(DOCS, 'TEST_CASES.md'), md);

// ---------- 3. shared CSS ----------
const CSS = `
@font-face { font-family: Inter; font-weight: 400; src: url(${font('inter/files/inter-latin-400-normal.woff2')}); }
@font-face { font-family: Inter; font-weight: 600; src: url(${font('inter/files/inter-latin-600-normal.woff2')}); }
@font-face { font-family: Inter; font-weight: 700; src: url(${font('inter/files/inter-latin-700-normal.woff2')}); }
@font-face { font-family: Inter; font-weight: 800; src: url(${font('inter/files/inter-latin-800-normal.woff2')}); }
@font-face { font-family: Nastaliq; font-weight: 400; src: url(${font('noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2')}); }
@font-face { font-family: Nastaliq; font-weight: 700; src: url(${font('noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-700-normal.woff2')}); }
* { box-sizing: border-box; }
body { font-family: Inter, 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 10.5pt; line-height: 1.55; margin: 0; }
h1 { font-size: 20pt; color: #064e3b; margin: 0 0 6pt; page-break-after: avoid; }
h2 { font-size: 14pt; color: #065f46; margin: 16pt 0 6pt; page-break-after: avoid; }
h3 { font-size: 11.5pt; color: #0f172a; margin: 12pt 0 4pt; page-break-after: avoid; }
p { margin: 0 0 6pt; }
ul, ol { margin: 0 0 6pt; padding-left: 18pt; }
li { margin-bottom: 2pt; }
table { border-collapse: collapse; width: 100%; margin: 4pt 0 10pt; font-size: 9pt; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: #065f46; color: #fff; text-align: left; padding: 4pt 5pt; font-weight: 600; }
td { border-bottom: 1px solid #e2e8f0; padding: 4pt 5pt; vertical-align: top; }
tr:nth-child(even) td { background: #f8fafc; }
code { background: #f1f5f9; padding: 0 3px; border-radius: 3px; font-size: 9pt; }
a { color: #047857; }
.urdu { font-family: Nastaliq, serif; direction: rtl; line-height: 2.2; }
figure { margin: 8pt 0 12pt; page-break-inside: avoid; text-align: center; }
figure img { max-width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; }
figcaption { font-size: 9pt; color: #475569; margin-top: 4pt; font-style: italic; }
.chapter { page-break-before: always; }
.pass { color: #15803d; font-weight: 700; }
.fail { color: #b91c1c; font-weight: 700; }
.callout { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 8pt 10pt; margin: 6pt 0 10pt; }
.warn { background: #fffbeb; border-color: #fde68a; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; }
.stat { border: 1px solid #a7f3d0; border-radius: 8px; padding: 8pt; text-align: center; }
.stat b { display: block; font-size: 20pt; color: #047857; }
`;

const img = (rel, caption, width = '100%') => `<figure><img src="${rel}" style="width:${width}"><figcaption>${caption}</figcaption></figure>`;

// ---------- 4. SRS.pdf ----------
const srsHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS} body{font-size:9.6pt} h2{margin-top:9pt} table{font-size:8.4pt}</style></head><body>${marked.parse(fs.readFileSync(path.join(DOCS, 'SRS.md'), 'utf8'))}</body></html>`;
fs.writeFileSync(path.join(DOCS, 'srs.html'), srsHtml);

// ---------- 5. Report ----------
const members = [
  ['M. Faran Ishfaq', '41000', 'Group lead. Node.js/Express server, Gemini + Groq AI integration (ai.js, prompts.js), fallback & caching, GitHub repository setup.'],
  ['Haleema Niaz', '41037', 'Module 1: PDF/image upload and OCR (pdf.js, Tesseract.js, Gemini Vision option), upload UI, OCR test files.'],
  ['Fatima tu Zahra', '40986', 'Modules 2 & 3: bilingual summary UI (Urdu RTL/Nastaliq), key-information extraction and highlighting, SRS and UML diagrams.'],
  ['Iqra Arooj', '40998', 'Modules 4 & 5: Q&A chat (incl. voice), PDF export (jsPDF), test case design and execution, report and presentation.'],
];

const e2eRows = e2e.results.map((r) => `<tr><td><b>${r.id}</b></td><td>${esc(r.title)}</td><td>${esc(r.steps)}</td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td class="${r.status === 'Pass' ? 'pass' : 'fail'}">${r.status}</td></tr>`).join('');
const unitRows = unit.map((u, i) => `<tr><td>U${String(i + 1).padStart(2, '0')}</td><td>${esc(u.suite)}</td><td>${esc(u.name)}</td><td class="${u.pass ? 'pass' : 'fail'}">${u.pass ? 'Pass' : 'Fail'}</td></tr>`).join('');

const report = `<!doctype html><html><head><meta charset="utf-8"><title>KaghazAsaan – Project Report</title><style>${CSS}
.title { height: 257mm; display: flex; flex-direction: column; justify-content: center; text-align: center; }
.title .logo { width: 90px; margin: 0 auto 14pt; }
.title h1 { font-size: 30pt; margin-bottom: 2pt; }
.title .ur { font-family: Nastaliq; font-size: 22pt; color: #047857; line-height: 2; }
.title .sub { font-size: 13pt; color: #334155; margin-bottom: 26pt; }
.title table { width: 70%; margin: 0 auto 20pt; font-size: 11pt; }
.title .meta { font-size: 10.5pt; color: #475569; line-height: 1.8; }
.toc li { margin-bottom: 3pt; }
</style></head><body>

<section class="title">
  <img class="logo" src="../client/public/logo.svg">
  <h1>KaghazAsaan</h1>
  <div class="ur">کاغذ آسان</div>
  <div class="sub">Official Document Simplifier – Project Report</div>
  <table>
    <tr><th>Member name</th><th>Roll No.</th></tr>
    ${members.map(([n, r]) => `<tr><td>${n}</td><td>${r}</td></tr>`).join('')}
  </table>
  <div class="meta">
    <b>Group No. 12</b> · Semester Project List B – Project B-10<br>
    BS Software Engineering, 7th Semester<br>
    Submission date: 25 December 2026<br>
    GitHub: <a href="${GITHUB}">${GITHUB}</a>
  </div>
</section>

<section class="chapter">
<h1>Contents</h1>
<ol class="toc">
  <li>Introduction</li><li>Problem Statement</li><li>Objectives</li><li>Scope</li>
  <li>SRS Summary (users, functional and non-functional requirements)</li>
  <li>Use Case Diagram</li><li>System Architecture</li>
  <li>Tools, Technologies and Free APIs Used</li>
  <li>Module-wise Description with Screenshots</li>
  <li>Testing: Test Case Table and Results</li>
  <li>Limitations</li><li>Future Work</li>
  <li>Contribution of Each Member</li><li>GitHub Repository and How to Run</li>
</ol>

<h2>1. Introduction</h2>
<p>Every year millions of Pakistanis receive official papers: electricity and gas notices, tax notices, bank letters, rent
agreements, court summons and university letters. These documents are usually written in formal legal English full of
phrases such as <i>"hereinafter"</i>, <i>"failing which"</i> and <i>"without prejudice"</i>. Many readers — even educated ones — cannot
quickly answer three simple questions: <b>What does this say? What must I do? By when, and how much?</b></p>
<p><b>KaghazAsaan</b> (<span class="urdu">کاغذ آسان</span>, "paper made easy") is a free web application that answers exactly
these questions. The user uploads a PDF or a phone photo of the document. The application reads the text with OCR, uses a
free AI model (Google Gemini) to explain it in simple English and simple Urdu, pulls out dates, deadlines, amounts, parties and
duties, lets the user ask questions in Urdu, Roman Urdu or English, and exports the explanation as a PDF.
The application is for understanding only and clearly states that it is <b>not legal advice</b>.</p>

<h2>2. Problem Statement</h2>
<p>Official documents use difficult language, and ordinary citizens often misunderstand deadlines, payable amounts and their
obligations. This leads to late-payment surcharges, disconnection of utilities, tax penalties, lost security deposits and
unnecessary visits to offices or paid agents. Existing translation tools translate word-by-word and do not explain <i>what action
is required</i>; general chatbots require copying text manually, do not highlight deadlines and are not designed for Urdu
speakers with low literacy. There is a need for a simple, free, bilingual tool that turns an official document into a clear
explanation with an action list.</p>

<h2>3. Objectives</h2>
<ol>
  <li>Accept PDF and image documents and extract their text reliably, including scanned pages (OCR in English and Urdu).</li>
  <li>Produce a plain-language summary, key points and step-by-step actions in <b>both English and Urdu</b>.</li>
  <li>Automatically extract and highlight <b>dates and deadlines, amounts, parties and duties</b>, with days remaining.</li>
  <li>Provide a <b>question-answer chat</b> grounded only in the uploaded document, in Urdu, Roman Urdu or English.</li>
  <li>Allow the user to <b>export</b> the explanation as a PDF to share or print.</li>
  <li>Keep the system <b>zero-cost</b>, privacy-friendly (keys on server, OCR in browser) and runnable with two commands.</li>
  <li>Stay usable when the free AI limit is reached (fallback provider, cache, Demo mode, offline mode).</li>
</ol>

<h2>4. Scope</h2>
<div class="grid2">
<div class="callout"><b>In scope</b><ul>
<li>Utility bills/notices, tax notices, rent/tenancy agreements, bank and official letters (English or Urdu)</li>
<li>PDF (digital/scanned), JPG, PNG, WEBP, TXT and pasted text</li>
<li>Summaries in English and Urdu; Q&amp;A in English, Urdu, Roman Urdu</li>
<li>Export to PDF / TXT, calendar reminder, print</li>
<li>Single-user use on a laptop or phone browser; history kept in the browser</li></ul></div>
<div class="callout warn"><b>Out of scope</b><ul>
<li>Legal advice or deciding what the user should do legally</li>
<li>Filing, paying or replying on the user's behalf</li>
<li>User accounts, cloud storage, multi-user sharing</li>
<li>Guaranteed recognition of handwriting or very poor photos</li>
<li>Paid APIs or services of any kind</li></ul></div>
</div>
</section>

<section class="chapter">
<h2>5. SRS Summary</h2>
<p>The full Software Requirements Specification is provided separately as <code>docs/SRS.pdf</code> (2 pages). A summary follows.</p>
<h3>5.1 Users</h3>
<table><tr><th>User</th><th>Main need</th></tr>
<tr><td>Ordinary citizen (consumer, tenant, taxpayer)</td><td>Understand a notice/bill/agreement in Urdu; know deadlines and amounts</td></tr>
<tr><td>Student / job seeker</td><td>Understand university, bank and job letters</td></tr>
<tr><td>Elderly or low-literacy user</td><td>Listen to the explanation; ask questions by voice in Urdu</td></tr>
<tr><td>Helper (family member, social worker)</td><td>Summarise, print or share a document for someone else</td></tr></table>
<h3>5.2 Functional requirements</h3>
<table><tr><th>ID</th><th>Requirement</th><th>Module</th></tr>
<tr><td>FR-1</td><td>Accept PDF, JPG, PNG, WEBP, TXT (≤ 15 MB) by drag &amp; drop / file picker, and pasted text</td><td>M1</td></tr>
<tr><td>FR-2</td><td>Extract text from digital PDFs (pdf.js); read scanned pages and photos with Gemini Vision (Auto, when a key is set) or Tesseract.js (English/Urdu/both), with progress and automatic fallback</td><td>M1</td></tr>
<tr><td>FR-3</td><td>View and correct extracted text and re-analyse</td><td>M1</td></tr>
<tr><td>FR-4</td><td>Identify the document type and show its most important facts (“At a glance”), then a plain-language summary, key points and next steps in English and Urdu (Gemini, Groq fallback)</td><td>M2</td></tr>
<tr><td>FR-5</td><td>Read the summary aloud (Web Speech API)</td><td>M2</td></tr>
<tr><td>FR-6</td><td>Extract dates (deadline flag, days remaining), amounts, parties and duties; highlight them in the text</td><td>M3</td></tr>
<tr><td>FR-7</td><td>Download a calendar reminder (.ics) for a deadline</td><td>M3</td></tr>
<tr><td>FR-8</td><td>Answer questions in English/Urdu/Roman Urdu (typed or voice) using only the document</td><td>M4</td></tr>
<tr><td>FR-9</td><td>Export the summary (EN/UR/both, optional chat) as PDF; also .txt and print</td><td>M5</td></tr>
<tr><td>FR-10</td><td>Keep a history of analysed documents in the browser; reopen/delete</td><td>–</td></tr>
<tr><td>FR-11</td><td>Demo mode with saved outputs; offline rule-based analysis when AI is unavailable</td><td>–</td></tr>
<tr><td>FR-12</td><td>Show "for understanding only, not legal advice" on every screen and in the PDF</td><td>–</td></tr></table>
<h3>5.3 Non-functional requirements</h3>
<table><tr><th>ID</th><th>Category</th><th>Requirement</th></tr>
<tr><td>NFR-1</td><td>Cost</td><td>Zero cost: free tiers and open-source libraries only; no credit card</td></tr>
<tr><td>NFR-2</td><td>Security</td><td>API keys only in <code>server/.env</code> (git-ignored), never sent to the browser; <code>.env.example</code> provided</td></tr>
<tr><td>NFR-3</td><td>Privacy</td><td>Digital PDFs are read in the browser; scans and photos go to Gemini Vision only when an AI key is set (choosing the Tesseract engine keeps OCR fully in the browser); history stays in the user's browser</td></tr>
<tr><td>NFR-4</td><td>Usability</td><td>Bilingual UI with correct right-to-left Urdu (Nastaliq font); summary in 3 clicks</td></tr>
<tr><td>NFR-5</td><td>Performance</td><td>Digital PDF text &lt; 2 s; AI summary normally &lt; 15 s; repeated documents served from cache instantly</td></tr>
<tr><td>NFR-6</td><td>Reliability</td><td>No crash on missing key, wrong key or free-limit (HTTP 429): fallback to Groq, cache, demo or offline with a clear message</td></tr>
<tr><td>NFR-7</td><td>Portability</td><td>Windows/macOS/Linux, Node.js ≥ 20, modern browser; responsive to 360 px phone width</td></tr>
<tr><td>NFR-8</td><td>Maintainability</td><td>One file per module, prompts in one file, automated unit and end-to-end tests</td></tr>
<tr><td>NFR-9</td><td>Accuracy</td><td>AI uses only facts in the document and says when something is not mentioned; rule-based cross-check of dates/amounts</td></tr></table>
</section>

<section class="chapter">
<h2>6. Use Case Diagram</h2>
<p>The primary actor is the <b>Citizen/User</b>. Two supporting systems take part: the free <b>Gemini/Groq AI API</b> (summary, key
information and chat) and the in-browser <b>Tesseract.js/pdf.js</b> OCR engine. "Upload PDF/image" always <i>includes</i> text
extraction; optional behaviours (listening, reminders, voice questions, .txt/print, correcting OCR text) <i>extend</i> the base use cases.</p>
${img('diagrams/use-case.png', 'Figure 1 – Use case diagram of KaghazAsaan')}
</section>

<section class="chapter">
<h2>7. System Architecture</h2>
<p>KaghazAsaan uses a simple three-tier architecture:</p>
<ol>
<li><b>Browser (React + Vite + Tailwind CSS).</b> All screens, OCR (pdf.js and Tesseract.js), rule-based extraction and highlighting,
PDF export (jsPDF), speech (Web Speech API) and storage (localStorage) run here. With an AI key, scanned pages and photos are read by Gemini Vision through the server (OCR engine <i>Auto</i>); with the <i>Tesseract</i> engine no image leaves the laptop.</li>
<li><b>Node.js + Express API.</b> A thin server that holds the API keys in <code>.env</code>, builds the prompts, calls the AI providers in
order (Gemini → Groq), parses and normalises the JSON, and caches results. Endpoints: <code>/api/health</code>, <code>/api/analyze</code>, <code>/api/chat</code>, <code>/api/ocr</code>.</li>
<li><b>Free cloud AI.</b> Google Gemini (<code>gemini-3.5-flash-lite</code>) is the primary model; Groq (<code>llama-3.3-70b-versatile</code>) is an optional fallback.</li>
</ol>
${img('diagrams/architecture.png', 'Figure 2 – System architecture')}
<h3>7.1 Processing flow</h3>
<ol>
<li>User uploads a file → <code>ocr.js</code> reads the PDF text layer; pages with almost no text are rendered to a canvas and OCR'd.</li>
<li>The text is shown with highlights (rule-based <code>extract.js</code>) and sent to <code>POST /api/analyze</code>.</li>
<li>The server sends the text with a strict JSON schema prompt to Gemini; on error/429 it tries Groq; the JSON is validated and returned.</li>
<li>The browser caches the result (hash of text) and shows Summary, Key info, Ask and Export tabs.</li>
<li>If no AI is available: saved demo output (sample documents) or an offline rule-based analysis is shown with a clear notice.</li>
</ol>
</section>

<section class="chapter">
<h2>8. Tools, Technologies and Free APIs Used</h2>
<table><tr><th>Area</th><th>Tool / API</th><th>Purpose</th><th>Cost</th></tr>
<tr><td>Front-end</td><td>React 19, Vite 8</td><td>Single-page application, fast dev server</td><td>Free, open source</td></tr>
<tr><td>Styling</td><td>Tailwind CSS 4, lucide-react icons, Inter + Noto Nastaliq Urdu (Fontsource)</td><td>Modern responsive UI, correct Urdu script</td><td>Free</td></tr>
<tr><td>Back-end</td><td>Node.js 24, Express 5, dotenv, cors</td><td>API proxy that keeps keys secret</td><td>Free</td></tr>
<tr><td>AI (text)</td><td><b>Google Gemini API</b> – gemini-3.5-flash-lite (Google AI Studio free key)</td><td>Summary EN/UR, extraction (JSON), chat</td><td>Free tier</td></tr>
<tr><td>AI (fallback)</td><td><b>Groq API</b> – llama-3.3-70b-versatile</td><td>Used automatically if Gemini fails / limit reached</td><td>Free tier</td></tr>
<tr><td>AI (vision)</td><td>Gemini Vision (same key)</td><td>Optional OCR for difficult Urdu scans</td><td>Free tier</td></tr>
<tr><td>OCR</td><td><b>Tesseract.js 7</b> (eng + urd models)</td><td>OCR of photos and scanned PDFs in the browser</td><td>Free, open source</td></tr>
<tr><td>PDF reading</td><td><b>pdf.js</b> (pdfjs-dist 6)</td><td>Text layer extraction, page rendering</td><td>Free, open source</td></tr>
<tr><td>PDF export</td><td><b>jsPDF 4</b>, html-to-image, Canvas 2D</td><td>A4 PDF with English and correctly shaped Urdu</td><td>Free, open source</td></tr>
<tr><td>Speech</td><td>Web Speech API</td><td>Listen to summary, voice questions</td><td>Free (browser)</td></tr>
<tr><td>Storage</td><td>localStorage</td><td>History, cache, settings</td><td>Free (browser)</td></tr>
<tr><td>Testing</td><td>Vitest, node:test, Puppeteer-core + Edge</td><td>Unit and end-to-end tests</td><td>Free</td></tr>
<tr><td>Version control</td><td>Git + GitHub</td><td>Source code hosting and collaboration</td><td>Free</td></tr></table>
<div class="callout"><b>Zero cost and key safety:</b> no paid API or credit card is used. The Gemini/Groq keys are placed in
<code>server/.env</code>, which is listed in <code>.gitignore</code> and excluded from the ZIP; a <code>.env.example</code> file shows the format.</div>
</section>

<section class="chapter">
<h2>9. Module-wise Description with Screenshots</h2>
<h3>Home screen</h3>
<p>The home screen offers file upload (drag &amp; drop), paste-text mode, OCR language (English / Urdu / Both) and engine selection,
three fictional sample documents, recent documents, and a "How it works" strip. The header shows whether the AI is available and has the Demo mode switch.</p>
${img('screenshots/01-home.png', 'Figure 3 – Home screen', '92%')}

<h3>Module 1 – PDF/image upload and OCR</h3>
<p><code>ocr.js</code> reads digital PDFs page by page with pdf.js. If a page contains fewer than 40 characters of text it is treated as
scanned: it is rendered at 2.2× resolution and read. With the default engine <i>Auto</i> this is done by Gemini Vision when an AI key is
set (much better for mixed Urdu/English, stamps and phone photos); if Gemini fails, or there is no key, Tesseract.js reads it in the
browser. PDF pages whose text layer contains Urdu are also re-read with Gemini Vision, because Urdu in PDF text layers often comes out in
the wrong order. Images are read directly. A progress screen
shows each stage. The extracted text is displayed with colour highlights (blue = date, green = amount, yellow = duty/deadline word,
purple = party) and can be edited and re-analysed if OCR made mistakes.</p>
${img('screenshots/09-ocr-image.png', 'Figure 4 – A phone photo of a notice read by Tesseract.js OCR in the browser (offline analysis shown, no API key)', '92%')}

<h3>Module 2 – Plain-language summary in Urdu and English</h3>
<p>The server sends the text to Gemini with a system prompt that requires simple language (class-6 level English, everyday Urdu in
Urdu script), only facts from the document, and a fixed JSON schema (summary, key points, actions, dates, amounts, parties, duties,
difficult terms, and <b>key facts</b>). The prompt first makes the model decide what the document is and lists, per type, what matters
to the reader (roll number slip: roll number, test date, reporting time, centre, what to bring; utility bill: due date, amount within and
after the due date, late surcharge; challan, notice, agreement …), and tells it to skip boilerplate. The Summary tab shows an urgency
banner, an <b>“At a glance”</b> card with these facts (English and Urdu labels), one simple paragraph in English and Urdu side by side,
key points and numbered next steps, with English / Urdu / Both toggles, a Listen button and Copy. Dates inside Urdu text are marked left-to-right so they never appear reversed.</p>
${img('screenshots/02-summary-en.png', 'Figure 5 – Plain-English summary next to the highlighted original', '92%')}
${img('screenshots/03-summary-ur.png', 'Figure 6 – The same summary in simple Urdu (Nastaliq, right-to-left)', '92%')}
<p>Two real results with the free Gemini key on test documents show what the reader sees first: for a roll number slip the roll number,
test date, reporting time, test time and centre; for a gas bill the due date, the amount before the due date and the amount after it.</p>
${img('slides/assets/slip-glance.png', 'Figure 7 – Real result for a roll number slip: “At a glance” card and one short paragraph in English and Urdu', '70%')}
${img('slides/assets/bill-glance.png', 'Figure 8 – Real result for a gas bill: due date, amount before and after the due date, and the fine', '70%')}

<h3>Module 3 – Key information extraction</h3>
<p>The Key info tab shows a sorted timeline of dates with "Deadline" badges and a live countdown ("in 11 days", "passed 7 days ago"),
an <i>Add reminder</i> link that downloads an .ics calendar event, amount cards, parties and a who-must-do-what table. A rule-based
scanner independently finds dates and amounts in the text as a cross-check of the AI.</p>
${img('screenshots/04-key-info.png', 'Figure 9 – Dates & deadlines, amounts, parties and duties', '80%')}

<h3>Module 4 – Question-answer chat</h3>
<p>Users can type or speak questions in English, Urdu or Roman Urdu. The server sends the document plus the last 8 messages to the AI
with the rule "answer only from the document; if it is not there, say so". Suggested questions help first-time users. Every answer
shows its source (Gemini, Groq, Demo or Offline) and can be read aloud.</p>
${img('screenshots/05-chat.png', 'Figure 10 – Chat with a Roman Urdu and an Urdu question', '92%')}

<h3>Module 5 – Export summary as PDF</h3>
<p>The Export tab shows a live preview. <code>exportPdf.js</code> builds an A4 PDF with jsPDF: English blocks are captured with
html-to-image, while Urdu blocks are drawn directly with the browser's Canvas text engine (right-to-left, Nastaliq), which gives correct
letter joining and number order. Page numbers and the disclaimer are added to every page. A .txt download and Print are also available.</p>
${img('screenshots/07-export.png', 'Figure 11 – Export tab with preview', '92%')}

<h3>Reliability features: AI mode, free-limit fallback and mobile view</h3>
<p>With a key, results come from Gemini (Figure 12). If the free limit is reached (HTTP 429) the server tries Groq; if no provider
works, the user sees a friendly message and an offline analysis instead of an error page (Figure 13). The layout is fully responsive (Figure 14).</p>
${img('screenshots/13-ai-summary.png', 'Figure 12 – AI analysis (Gemini API format) in English and Urdu', '92%')}
${img('screenshots/16-rate-limit.png', 'Figure 13 – Graceful fallback when the free-tier limit is reached', '92%')}
${img('screenshots/18-mobile.png', 'Figure 14 – Mobile layout (390 px)', '34%')}
</section>

<section class="chapter">
<h2>10. Testing</h2>
<p><b>Strategy.</b> Testing was done at two levels and is fully automated so it can be repeated during the viva:</p>
<ul>
<li><b>Unit tests</b> (Vitest for the client, node:test for the server) check date parsing, amount/duty/party extraction, sentence splitting,
offline Q&amp;A, the Urdu number-direction fix, API validation, provider fallback, JSON parsing and caching. Run with <code>npm test</code>.</li>
<li><b>End-to-end tests</b> (<code>npm run test:e2e</code>) start the real server and React app and drive them in headless ${esc(e2e.browser.replace('.exe', ''))} like a user:
uploading real PDF/PNG files, clicking tabs, chatting, exporting the PDF and checking the downloaded file. AI test cases use a local mock
server that answers in exactly the same format as the Google Gemini API, so they run without a key or quota.</li>
</ul>
<div class="grid2" style="grid-template-columns:1fr 1fr 1fr">
<div class="stat"><b>${e2ePass}/${e2e.results.length}</b>end-to-end test cases passed</div>
<div class="stat"><b>${unitPass}/${unit.length}</b>unit tests passed</div>
<div class="stat"><b>${new Date(e2e.ranAt).toLocaleDateString('en-GB')}</b>date executed</div>
</div>
<h3>10.1 Test case table (end-to-end)</h3>
<table><tr><th style="width:5%">ID</th><th style="width:15%">Test case</th><th style="width:18%">Steps</th><th style="width:22%">Expected result</th><th style="width:32%">Actual result</th><th style="width:8%">Pass/Fail</th></tr>${e2eRows}</table>
<h3>10.2 Unit tests</h3>
<table><tr><th>#</th><th>Suite</th><th>Test</th><th>Result</th></tr>${unitRows}</table>
<h3>10.3 Results and observations</h3>
<ul>
<li>All test cases passed. Two defects were found by these tests during development and fixed: the sentence splitter broke sentences
after "Rs." (fixed with an abbreviation rule), and dates inside Urdu text were displayed reversed, e.g. 2027-01-05 instead of 05-01-2027
(fixed by marking numbers left-to-right; verified with pixel matching).</li>
<li>The PDF export originally failed on Tailwind's <code>oklch()</code> colours with html2canvas; it was replaced by html-to-image and a canvas Urdu renderer.</li>
<li>Tesseract.js read the printed English notice photo correctly (amount 18,450 and date 05-01-2027 found). OCR of Urdu documents is slower and less accurate; Gemini Vision is offered for those.</li>
<li>Tesseract.js reads a page as one text block by default, which mixed up the columns of bill tables. Switching it to automatic page
layout (page segmentation mode 3) made the gas and electricity bills readable without AI (due date, amount and fine all found).</li>
<li>The AI sometimes wrote an Urdu word in Hindi or Bengali letters (e.g. "टेस्टिंग"). The server now asks once more and, if needed,
spells such words with Urdu letters (ٹیسٹنگ), so the Urdu summary always shows only Urdu script.</li>
</ul>
<h3>10.4 Live testing with real-style documents</h3>
<p>Besides the automated tests, the app was run by hand with a real free Gemini key (model <code>gemini-3.5-flash-lite</code>) on seven
realistic, fictional documents: a roll number slip (clear image and a rotated, blurred phone photo), a gas bill, a scanned electricity
bill PDF, a bank letter PDF (English + Urdu), an Urdu notice and a pasted fee challan. For every document the <i>At a glance</i> card showed
the facts a reader needs, and the one-paragraph English and Urdu summaries explained them in simple words. Each document took 5 to 11 seconds.</p>
<table><tr><th>Document</th><th>Main facts shown (AI)</th><th>Without AI (offline)</th></tr>
<tr><td>Roll number slip / phone photo</td><td>Roll no 4410237, test 17-01-2027, reporting 08:30 AM, test 09:30–11:00 AM, centre address</td><td>Same 7 facts found (clear image)</td></tr>
<tr><td>Gas bill</td><td>Due 12-01-2027, pay Rs. 4,860; after due date Rs. 5,346 (fine Rs. 486)</td><td>Same facts found</td></tr>
<tr><td>Scanned electricity bill</td><td>Due 15-01-2027, Rs. 9,230 / Rs. 10,153, reference no., 412 units</td><td>Same facts found</td></tr>
<tr><td>Urdu notice</td><td>Remove goods by 27-12-2026 or Rs. 5,000 fine</td><td>Deadline and fine found</td></tr>
<tr><td>Bank letter / fee challan</td><td>Deadline 31-01-2027 and documents needed / Rs. 45,500 by 10-01-2027</td><td>Not tested offline</td></tr>
</table>
<p>The chat answered follow-up questions correctly, including Roman Urdu ones such as <i>"Agar main 15 January ko bill doon to kitne paise
lagenge?"</i> (answer: after the due date, Rs. 5,346).</p>
</section>

<section class="chapter">
<h2>11. Limitations</h2>
<ul>
<li>The AI can make mistakes or miss details; the original text is always shown and the app is <b>not legal advice</b>.</li>
<li>Free tiers have per-minute and daily request limits; heavy use needs waiting, the Groq fallback or Demo mode.</li>
<li>AI features and the first OCR model download need internet; without it only Demo/offline mode works.</li>
<li>Tesseract OCR quality drops on blurred, skewed or handwritten documents and on Urdu Nastaliq print.</li>
<li>Very long documents are cut to the first 30,000 characters (PDFs to 15 pages) to stay inside free-tier limits.</li>
<li>Offline mode only lists the main labelled facts (roll no, dates, amounts) in English and Urdu; a full simple explanation needs the AI. Urdu text-to-speech depends on voices installed in the browser.</li>
<li>History is stored only in one browser; there are no user accounts or cloud sync.</li>
</ul>
<h2>12. Future Work</h2>
<ul>
<li>Fully offline AI with a small local model (Ollama on the laptop, or WebLLM/Transformers.js in the browser).</li>
<li>Better Urdu OCR (fine-tuned Nastaliq model) and handwriting support.</li>
<li>Templates and glossaries for common Pakistani documents (utility bills, FBR notices, NADRA, court summons) and links to official helplines.</li>
<li>Reply-letter and application drafts (e.g., installment request) in English and Urdu.</li>
<li>Mobile app (PWA) with camera capture, WhatsApp sharing and push reminders before deadlines.</li>
<li>Optional accounts with encrypted cloud history; Sindhi, Punjabi and Pashto explanations.</li>
</ul>
</section>

<section class="chapter">
<h2>13. Contribution of Each Member</h2>
<table><tr><th>Member</th><th>Roll No.</th><th>Main contribution</th></tr>
${members.map(([n, r, c]) => `<tr><td><b>${n}</b></td><td>${r}</td><td>${c}</td></tr>`).join('')}</table>
<p>All members took part in requirement gathering, testing the application with real documents, and preparing the presentation.
Each member's commits can be seen in the GitHub history.</p>

<h2>14. GitHub Repository and How to Run</h2>
<div class="callout"><b>Repository:</b> <a href="${GITHUB}">${GITHUB}</a></div>
<ol>
<li>Install Node.js 20+ and clone the repository (or unzip the <code>code</code> folder).</li>
<li><code>npm install</code></li>
<li>Copy <code>server/.env.example</code> to <code>server/.env</code> and paste a free Gemini key from <a href="https://aistudio.google.com/apikey">aistudio.google.com/apikey</a> (optional: Groq key).</li>
<li><code>npm run dev</code> and open <code>http://localhost:5173</code>.</li>
<li>Tests: <code>npm test</code> and <code>npm run test:e2e</code>.</li>
</ol>
<h3>References</h3>
<ul>
<li>Google AI for Developers – Gemini API documentation, ai.google.dev</li>
<li>Groq – OpenAI-compatible chat completions API, console.groq.com/docs</li>
<li>Tesseract.js – github.com/naptha/tesseract.js · Mozilla pdf.js – mozilla.github.io/pdf.js</li>
<li>jsPDF – github.com/parallax/jsPDF · React – react.dev · Vite – vite.dev · Tailwind CSS – tailwindcss.com</li>
<li>MDN Web Docs – Web Speech API, Canvas 2D <code>direction</code>, Unicode Bidirectional Algorithm (UAX #9)</li>
</ul>
</section>
</body></html>`;
fs.writeFileSync(path.join(DOCS, 'report.html'), report);

// ---------- 6. print to PDF ----------
const browser = await puppeteer.launch({ executablePath, headless: true });
async function toPdf(htmlFile, pdfFile, footer = true) {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(DOCS, htmlFile)).href, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: path.join(DOCS, pdfFile),
    format: 'A4',
    printBackground: true,
    margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' },
    displayHeaderFooter: footer,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between;font-family:Arial"><span>KaghazAsaan – Group 12</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  });
  await page.close();
  console.log('wrote', pdfFile);
}
await toPdf('report.html', 'Report.pdf');
await toPdf('srs.html', 'SRS.pdf');
await browser.close();
// keep only the PDFs: one report, one SRS (the HTML was only needed for printing)
for (const f of ['report.html', 'srs.html']) fs.rmSync(path.join(DOCS, f), { force: true });
