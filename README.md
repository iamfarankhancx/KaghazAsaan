# KaghazAsaan – Official Document Simplifier (کاغذ آسان)

> **Group 12 · BS Software Engineering, 7th Semester · Semester Project List B (B‑10)**
>
> Official letters, notices and agreements use difficult language. In KaghazAsaan the user uploads the
> document (PDF or photo). The AI explains it in **simple English and simple Urdu**, highlights **dates,
> deadlines, amounts, parties and duties**, and **answers questions** about it.
> *For understanding only, not legal advice.*

| Member | Roll No. |
|---|---|
| Haleema Niaz | 41037 |
| M. Faran Ishfaq | 41000 |
| Fatima tu Zahra | 40986 |
| Iqra Arooj | 40998 |

---

## Features (main modules)

| # | Module | How it works |
|---|---|---|
| 1 | **PDF / image upload and OCR** | Drag & drop a PDF, JPG, PNG or WEBP. Digital PDFs are read with **pdf.js**. Scanned pages and photos are read with **Gemini Vision** when the AI key is set (OCR engine **Auto** – best for mixed Urdu/English, stamps and phone photos), otherwise **in the browser** with **Tesseract.js** (English, Urdu or both); if Gemini fails it falls back to Tesseract automatically. OCR text can be corrected and re-analysed. |
| 2 | **Plain-language summary in Urdu and English** | **Google Gemini** (free tier), with **Groq / Llama 3.3** as a fallback, first works out what the document is (bill, roll number slip, notice, challan, agreement …) and shows the facts that matter most in an **"At a glance"** card (e.g. roll number, test date, reporting time and centre – or due date, amount, amount after due date and late fine), then one simple paragraph in English **and** Urdu (shown side by side), key points and "what you should do" steps. A **Listen** button reads it aloud (Web Speech API). |
| 3 | **Key information extraction** | Dates and deadlines (with a "in 11 days" countdown and a calendar reminder `.ics`), amounts, parties, and duties (who must do what, and by when). A rule-based scanner also highlights dates, amounts and duty words in the document text and cross-checks the AI. |
| 4 | **Question-answer chat** | Ask in English, Urdu or Roman Urdu (typed, or spoken with the mic). Answers come only from the document. |
| 5 | **Export summary as PDF** | One click gives an A4 PDF (**jsPDF**) with the summary in English and/or Urdu, key info and optionally the chat. A `.txt` download and Print are also available. |

**Extra:** Demo mode (saved sample outputs, works without internet or quota), offline fallback when no key is set
or the free limit is reached, result caching (saves quota), history in localStorage, and a responsive mobile layout.

---

## Free APIs, models and libraries used (zero cost, no credit card)

| Need | Free tool | Where it runs |
|---|---|---|
| Text AI (summary, extraction, chat) | **Google Gemini API** (`gemini-3.5-flash-lite`, free key from Google AI Studio) | Server → Google |
| Text AI fallback | **Groq API** free tier (`llama-3.3-70b-versatile`) – optional | Server → Groq |
| AI OCR (optional) | **Gemini Vision** (same free key) | Server → Google |
| OCR | **Tesseract.js** (`eng` + `urd` language models) | In the browser |
| PDF reading | **pdf.js** (`pdfjs-dist`) | In the browser |
| PDF export | **jsPDF** + **html-to-image** | In the browser |
| Speech (listen / voice questions) | **Web Speech API** | In the browser |
| UI | React 19 + Vite, Tailwind CSS v4, lucide-react icons, Inter & Noto Nastaliq Urdu fonts (self-hosted via Fontsource) | In the browser |
| Backend | Node.js + Express (keeps the API key secret) | Your laptop |
| Storage | localStorage (history, cache, settings) | In the browser |

> Free tiers have daily request limits. KaghazAsaan caches results (server memory + browser) and has a
> **Demo mode** with saved outputs so the presentation works even if a limit is reached.

---

## Step-by-step: install and run

### 1. Requirements
- **Node.js 20 or newer** (tested with Node 24) – <https://nodejs.org>
- Internet for the first run (to download packages and, on first OCR, the Tesseract language model ~10–15 MB)
- A modern browser (Chrome or Edge recommended)

### 2. Get the code
```bash
git clone https://github.com/iamfarankhancx/KaghazAsaan.git
cd KaghazAsaan
```
(or unzip the `code` folder from the submission ZIP and open a terminal inside it)

### 3. Install
```bash
npm install
```
This one command installs both the `client` and the `server` (npm workspaces).

### 4. Add your FREE API key (optional but recommended)
1. Open <https://aistudio.google.com/apikey>, sign in with a Google account and click **Create API key** (free, no credit card).
2. Copy `server/.env.example` to `server/.env`:
   - Windows: `copy server\.env.example server\.env`
   - macOS/Linux: `cp server/.env.example server/.env`
3. Open `server/.env` and paste the key right after the `=` (no spaces, no quotes): `GEMINI_API_KEY=your_key_here`
   (Google keys start with `AIza…` or `AQ.…`).
4. *(Optional)* a free Groq key from <https://console.groq.com/keys> (starts with `gsk_`) can go in `GROQ_API_KEY=` for
   automatic fallback. **Do not put the Gemini key there** – leave it empty if you have no Groq key.
5. Keep `GEMINI_MODEL=gemini-3.5-flash-lite`. If Google ever retires it (error "model not found or retired"),
   put any current free model name from Google AI Studio there.

> Without a key the app still runs: the sample documents work in **Demo mode**, and your own documents get a
> basic **offline** analysis (the type of document, key facts such as roll number, due date and amounts found with
> patterns, and a short note in English and Urdu).

### 5. Run
```bash
npm run dev
```
Then open **<http://localhost:5173>**. The API server runs on port 5000 (the React app proxies `/api` to it).
In the terminal, `AI providers: gemini` means your key was found; the header of the app then shows **AI: Gemini**.
After changing `server/.env`, stop with **Ctrl + C** and run `npm run dev` again.

### 6. Try it
- Click a **sample document** (or switch on **Demo mode** first for guaranteed offline results), or
- Upload one of the test files in `client/public/samples/`:
  `electricity-notice-photo.png` (OCR), `electricity-notice-scanned.pdf` (scanned PDF → OCR), `tax-notice-digital.pdf` (digital PDF).
  `roll-number-slip.png` and `gas-bill.png` show the **At a glance** card (roll number, test date/time/centre; due date, amount and fine).
  All sample files are fictional.

---

## Tests

```bash
npm test               # unit tests: client (Vitest, 22 tests) + server (node:test, 16 tests)
npm run test:e2e       # 20 end-to-end tests in headless Edge/Chrome (own ports 5200/5373, never uses your real key)
```
The end-to-end tests start the real app. AI test cases use a local **mock Gemini** server that answers in the same
format as Google's API, so they run without a key and without using quota. Results are written to
`docs/test-results.json`; the test case table is in [`docs/TEST_CASES.md`](docs/TEST_CASES.md).

---

## Project structure

```
KaghazAsaan/
├─ client/                      React + Vite + Tailwind front-end
│  ├─ public/samples/           test PDFs / image for OCR
│  └─ src/
│     ├─ App.jsx                app flow: upload → OCR → analyse → workspace
│     ├─ components/            Header, UploadPanel, Workspace, SummaryTab, KeyInfoTab, ChatTab, ExportTab …
│     ├─ lib/
│     │  ├─ ocr.js              Module 1 – pdf.js + Tesseract.js (+ Gemini Vision)
│     │  ├─ api.js              calls to our Express API
│     │  ├─ extract.js          rule-based dates / amounts / duties / parties + highlighting
│     │  ├─ offline.js          offline analysis and keyword Q&A (no AI)
│     │  ├─ exportPdf.js        Module 5 – jsPDF export, .txt, .ics reminder
│     │  ├─ speech.js           Web Speech API (listen + voice input)
│     │  └─ storage.js          localStorage history, cache, settings
│     └─ data/samples.js        fictional sample documents + saved demo outputs
├─ server/                      Node.js + Express API (keeps keys secret)
│  ├─ src/app.js                /api/health, /api/analyze, /api/chat, /api/ocr
│  ├─ src/ai.js                 Gemini + Groq providers, fallback, JSON parsing
│  ├─ src/prompts.js            prompt templates
│  ├─ test/                     server unit tests
│  └─ .env.example              copy to .env and add your free key
├─ docs/                        Report.pdf, Presentation.pptx, SRS, diagrams, test cases, screenshots
└─ scripts/                     e2e tests, sample-file generator, report/slide builders
```

## API (server)

| Method | Endpoint | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | – | which AI providers are configured |
| POST | `/api/analyze` | `{ text }` | `{ analysis, provider, model, cached }` |
| POST | `/api/chat` | `{ text, question, history }` | `{ answer, provider }` |
| POST | `/api/ocr` | `{ mimeType, data(base64) }` | `{ text }` (Gemini Vision) |

## Security and privacy
- API keys live only in `server/.env`, which is git-ignored and never sent to the browser. Only `.env.example` is shared.
- OCR runs locally in the browser; only the extracted **text** is sent to the AI.
- History is stored only in your own browser (localStorage) and can be cleared from the home page.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Server offline" badge | Run `npm run dev` from the project root (it starts both server and client). |
| "No API key – offline mode" | Add `GEMINI_API_KEY` to `server/.env` and restart `npm run dev`. |
| "free-tier limit reached" | Wait a minute, add a Groq key as fallback, or switch on **Demo mode**. |
| OCR is slow the first time | The Tesseract language model is downloaded once and then cached by the browser. |
| "Gemini model not found or retired" | Google retires old models. Set `GEMINI_MODEL` in `server/.env` to a current free model (default `gemini-3.5-flash-lite`; see the model list in Google AI Studio) and restart. |
| "Groq API key is invalid" | `GROQ_API_KEY` must be a key from console.groq.com (starts with `gsk_`), not the Gemini key. Leave it empty if you do not use Groq. |
| "Gemini is busy (high demand)" | Temporary on Google's side – the server already retries once. Wait a minute or use Demo mode. |

## Disclaimer
KaghazAsaan explains documents for **understanding only**. It is **not legal advice**. Always check the original
document and consult a qualified lawyer or the issuing office for decisions. All sample documents are fictional.
