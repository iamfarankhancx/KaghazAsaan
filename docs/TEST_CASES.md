# Test Cases – KaghazAsaan

End-to-end tests were executed automatically on **25/12/2026, 11:22:42** in headless **Microsoft Edge** with `npm run test:e2e`.
AI test cases (TC13–TC16, TC19, TC20) use a local mock server that answers exactly like the Google Gemini API, so they run without a key or quota.

**Result: 20/20 end-to-end test cases passed · 38/38 unit tests passed.**

| ID | Test case | Steps | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|
| TC01 | Home page loads and shows server/AI status | Open http://localhost:5173 with server running without API key | Upload panel, 3 sample documents and status "No API key – offline mode" are shown | Home page shown with 3 samples; status: "No API key – offline mode" | **Pass** |
| TC02 | Open sample document in Demo mode – English summary | Turn on Demo mode, click "Electricity Disconnection Notice" | Workspace opens with plain-English summary, urgency "high" and highlighted text | English summary shown (mentions Rs. 18,450); 16 highlights in document text | **Pass** |
| TC03 | Switch summary to Urdu | In Summary tab click "اردو" | Summary is shown in Urdu script, right-to-left, Nastaliq font | Urdu summary displayed, direction=rtl, font="Noto Nastaliq Urdu"; dates keep correct order (6 numbers marked LTR) | **Pass** |
| TC04 | Key information extraction (dates, amounts, parties, duties) | Open "Key info" tab | Dates sorted with deadline badges & countdown; 3 amounts; parties and duties listed | 5 dates (3 deadlines with countdown), 3 amounts, parties & duties shown | **Pass** |
| TC05 | Chat – Roman Urdu question (Demo mode) | Ask tab → type "Kitni raqam deni hai?" → Ask | Answer in Roman Urdu mentioning Rs. 18,450 | Roman Urdu answer with Rs. 18,450 shown; Urdu suggested question answered in Urdu | **Pass** |
| TC06 | Chat – question not in document (offline retrieval) | Ask "zzz qqq xyz" | App says it could not find this in the document (no made-up answer) | Answer: "Offline mode: I could not find a sentence in the document about this…" | **Pass** |
| TC07 | Export summary as PDF | Export tab → choose Both → Download PDF | A PDF file is downloaded containing the summary (English + Urdu) | Downloaded "KaghazAsaan-Final-Disconnection-Notice-Unpaid-Electricity-Bill.pdf" (927 KB, valid PDF header) | **Pass** |
| TC08 | Upload digital PDF (pdf.js text layer) | Upload samples/tax-notice-digital.pdf | Text is extracted directly (no OCR) and contains "15-01-2027" | Extracted with "pdf text layer"; deadline 15-01-2027 highlighted; offline analysis shown with warning | **Pass** |
| TC09 | Upload photo of a notice (Tesseract.js OCR) | OCR language English, upload samples/electricity-notice-photo.png | OCR reads the text in the browser; amount "18,450" and date "05-01-2027" are found | Tesseract OCR extracted 1810 chars; "18,450" found; date 05-01-2027 found | **Pass** |
| TC10 | Upload scanned PDF (no text layer → OCR fallback) | Upload samples/electricity-notice-scanned.pdf | App detects scanned page, runs OCR and shows the text | Method shown as "OCR (Tesseract.js)"; notice text extracted from the scanned page | **Pass** |
| TC11 | Unsupported file type is rejected | Upload a .docx file | Friendly error: "Unsupported file…"; app stays on home page | Error "Unsupported file. Please upload a PDF, image (PNG/JPG/WEBP) or .txt file." shown | **Pass** |
| TC12 | Paste text validation | Paste text tab → type "hello" | "Explain this text" button stays disabled for text under 20 characters | Button disabled (5 characters entered) | **Pass** |
| TC13 | AI analysis through server (Gemini API format) | Start server with GEMINI key (mock endpoint), paste a water bill notice, click Explain | Server calls Gemini, returns JSON; UI shows "Source: Google Gemini", the key facts and English + Urdu summary | Summary from provider "gemini" displayed in English and Urdu, with the "At a glance" key facts | **Pass** |
| TC14 | AI question-answer chat | Ask tab → "When is the last date?" | Answer from Gemini shown with "Gemini" badge | AI answer "The last date to pay is 20-01-2027" shown with Gemini badge | **Pass** |
| TC15 | Result caching saves API quota | Paste the same text again | Result comes from cache – no new Gemini request | Source shown as "Saved result (cache)"; 0 new API calls | **Pass** |
| TC16 | Free-tier limit reached (HTTP 429) – graceful fallback | Mock Gemini returns 429; paste a new notice | Friendly warning about the limit and an offline analysis instead of a crash | Warning "Gemini free-tier limit reached… switch on Demo mode" shown; offline analysis displayed | **Pass** |
| TC17 | History is saved in localStorage | Reload the browser and look at "Recent documents" | Previously opened documents are listed and can be reopened | 7 documents listed after reload; reopening works | **Pass** |
| TC18 | Responsive layout on mobile | Open the app at 390×844 (phone size) | Layout stacks into one column without horizontal scrolling | Single-column layout, no horizontal scroll | **Pass** |
| TC19 | AI unavailable – offline mode still shows the key facts | Mock Gemini returns 429; paste a roll number slip | "At a glance" shows roll number, test date and reporting time; summary is a short offline note, not the raw text | Key facts: roll number 4410237, test date 17-01-2027, reporting time 08:30 AM; short offline summary in English and Urdu | **Pass** |
| TC20 | Photo read with Gemini Vision (Auto OCR engine) | AI available; OCR engine "Auto"; upload samples/electricity-notice-photo.png | The picture is read by Gemini Vision through the server (method "OCR (Gemini Vision)") and then explained | Method "OCR (Gemini Vision)"; 2 Gemini calls (read picture + explain) | **Pass** |

## Unit tests

| # | Suite | Test | Result |
|---|---|---|---|
| U01 | client · bidi.test.js | fixUrduNumbers (Urdu date direction fix) › adds a Left-to-Right Mark before dates inside Urdu text | Pass |
| U02 | client · bidi.test.js | fixUrduNumbers (Urdu date direction fix) › leaves English text unchanged | Pass |
| U03 | client · extract.test.js | toISODate › parses day-first numeric dates (Pakistan format) | Pass |
| U04 | client · extract.test.js | toISODate › parses written dates | Pass |
| U05 | client · extract.test.js | toISODate › rejects impossible dates | Pass |
| U06 | client · extract.test.js | extraction on sample electricity notice › finds all dates and flags deadlines | Pass |
| U07 | client · extract.test.js | extraction on sample electricity notice › finds amounts with currency | Pass |
| U08 | client · extract.test.js | extraction on sample electricity notice › finds duty sentences | Pass |
| U09 | client · extract.test.js | parties › finds people, organisations and CNIC numbers | Pass |
| U10 | client · extract.test.js | helpers › counts days until a deadline | Pass |
| U11 | client · extract.test.js | helpers › builds non-overlapping highlight ranges | Pass |
| U12 | client · extract.test.js | helpers › splits English and Urdu sentences | Pass |
| U13 | client · extract.test.js | offline mode › produces an analysis without AI | Pass |
| U14 | client · extract.test.js | offline mode › answers Roman Urdu questions by retrieval | Pass |
| U15 | client · extract.test.js | context sentences › keeps "Rs." inside the sentence used as context | Pass |
| U16 | client · keyfacts.test.js | offline key facts › reads a roll number slip | Pass |
| U17 | client · keyfacts.test.js | offline key facts › reads a gas bill without mixing up the two amounts | Pass |
| U18 | client · keyfacts.test.js | offline key facts › writes a short bilingual summary instead of copying the raw text | Pass |
| U19 | client · keyfacts.test.js | offline key facts › handles OCR quirks: two table cells on one line, and header row + value row | Pass |
| U20 | client · keyfacts.test.js | offline key facts › answers "kab aur kahan" from the key facts when there is no AI | Pass |
| U21 | client · keyfacts.test.js | offline key facts › keeps "AM" in a time range, reads the bill month, and picks the due date as the key date | Pass |
| U22 | client · keyfacts.test.js | offline key facts › understands an Urdu notice without AI (type, deadline with "تک", fine) | Pass |
| U23 | server · api.test.js | health reports no AI when no keys are set | Pass |
| U24 | server · api.test.js | analyze rejects text that is too short (400) | Pass |
| U25 | server · api.test.js | analyze returns 503 NO_KEY without keys | Pass |
| U26 | server · api.test.js | analyze calls Gemini, normalises the JSON and caches the result | Pass |
| U27 | server · api.test.js | rate limit (429) from Gemini falls back to Groq in auto mode | Pass |
| U28 | server · api.test.js | when Gemini and Groq both fail, the Gemini (main) error is reported | Pass |
| U29 | server · api.test.js | Gemini "high demand" (503) is retried once | Pass |
| U30 | server · api.test.js | rate limit with a single provider returns a friendly 429 | Pass |
| U31 | server · api.test.js | chat rejects an empty question | Pass |
| U32 | server · api.test.js | ocr rejects non-image input | Pass |
| U33 | server · api.test.js | parseJsonLoose handles fenced and noisy JSON | Pass |
| U34 | server · api.test.js | normalizeAnalysis fills missing fields and drops bad ISO dates | Pass |
| U35 | server · api.test.js | provider order respects AI_PROVIDER=groq | Pass |
| U36 | server · api.test.js | normalizeAnalysis keeps valid key facts and drops empty ones | Pass |
| U37 | server · api.test.js | Urdu text with Hindi/Bengali letters is generated again once | Pass |
| U38 | server · api.test.js | if the model keeps using Hindi letters, those words are spelled with Urdu letters | Pass |
