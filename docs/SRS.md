# Software Requirements Specification (SRS) – KaghazAsaan

**Project:** KaghazAsaan – Official Document Simplifier (B‑10) · **Group:** 12 · **Version:** 1.0 · **Date:** 25 December 2026
**Members:** Haleema Niaz (41037), M. Faran Ishfaq (41000), Fatima tu Zahra (40986), Iqra Arooj (40998)

## 1. Problem
Official letters, utility notices, tax notices and agreements in Pakistan are written in difficult legal English
("hereinafter", "failing which", "without prejudice"). Many people cannot tell **what they must do, by when, and how
much they must pay**. Missing a deadline can mean penalties, disconnection or legal action. Lawyers and agents cost
money, and people are often embarrassed to ask.

## 2. Purpose and scope
KaghazAsaan is a web application that lets a user upload a document (PDF or photo), reads the text with OCR, and
uses a free AI model to explain it in **simple English and simple Urdu**, extract **dates, deadlines, amounts,
parties and duties**, answer **questions** about the document, and **export** the explanation as a PDF.
It runs on a laptop with `npm install` and `npm run dev`, costs nothing (free APIs only), and is **for
understanding only, not legal advice**.
*Out of scope:* legal advice, filing or paying on the user's behalf, user accounts and cloud storage,
handwritten-document recognition guarantees.

## 3. Users
| User | Need |
|---|---|
| Ordinary citizen (consumer, tenant, taxpayer) | Understand a notice/bill/agreement in Urdu; know deadlines and amounts |
| Student / first-time job seeker | Understand university, bank or job letters |
| Elderly or low-literacy user | Listen to the explanation; ask questions by voice in Urdu |
| Helper (family member, social worker) | Quickly summarise and print/share a document for someone else |

## 4. Functional requirements
| ID | Requirement | Module |
|---|---|---|
| FR‑1 | The system shall accept PDF, JPG, PNG, WEBP and TXT files up to 15 MB (drag & drop or file picker) and pasted text. | M1 |
| FR‑2 | The system shall extract text from digital PDFs (pdf.js) and read scanned pages and photos with Gemini Vision when a key is set, otherwise (or on failure) with Tesseract.js OCR (English/Urdu/both), showing progress. | M1 |
| FR‑3 | The user shall be able to view and correct the extracted text and re-analyse it. | M1 |
| FR‑4 | The system shall identify the document type, show its most important facts (“At a glance”, e.g. roll number and test centre, or due date and amount) and generate a plain-language summary, key points and next steps in **English and Urdu** using a free AI API (Gemini; Groq fallback). | M2 |
| FR‑5 | The system shall read the summary aloud (Web Speech API). | M2 |
| FR‑6 | The system shall extract dates (with deadline flag and days remaining), amounts, parties and duties, and highlight dates, amounts and duty words in the document text. | M3 |
| FR‑7 | The user shall be able to download a calendar reminder (.ics) for a deadline. | M3 |
| FR‑8 | The user shall be able to ask questions in English, Urdu or Roman Urdu (typed or by voice) and get answers based only on the document. | M4 |
| FR‑9 | The system shall export the summary (English/Urdu/both, optional chat) as a PDF; .txt download and print shall also be available. | M5 |
| FR‑10 | The system shall keep a history of analysed documents in the browser and allow reopening and deleting them. | – |
| FR‑11 | The system shall provide a Demo mode with saved outputs, and an offline rule-based analysis when no AI is available or the free limit is reached. | – |
| FR‑12 | The system shall show the disclaimer "for understanding only, not legal advice" on every screen and in the exported PDF. | – |

## 5. Non-functional requirements
| ID | Category | Requirement |
|---|---|---|
| NFR‑1 | Cost | Zero cost: only free tiers / open-source libraries; no credit card. |
| NFR‑2 | Security | API keys are stored only in `server/.env` (git-ignored); the browser never receives them; `.env.example` is provided. |
| NFR‑3 | Privacy | Digital PDFs are read in the browser. Scans and photos are sent to Gemini Vision only when an AI key is set (the Tesseract engine keeps OCR fully in the browser). History stays in the user's own browser. |
| NFR‑4 | Usability | Bilingual (English/Urdu, correct RTL and Nastaliq font), simple language, a new user can get a summary in 3 clicks. |
| NFR‑5 | Performance | Digital PDF text extraction < 2 s; AI summary normally < 15 s; repeated documents served from cache instantly. |
| NFR‑6 | Reliability | No crash when the AI is unavailable, the key is wrong or the free limit (HTTP 429) is reached — the app falls back to Groq, cache, demo or offline mode with a clear message. |
| NFR‑7 | Portability | Runs on Windows/macOS/Linux with Node.js ≥ 20 and a modern browser; responsive down to 360 px phone width. |
| NFR‑8 | Maintainability | Modular code (one file per module), prompts in one file, automated unit and end-to-end tests. |
| NFR‑9 | Accuracy / honesty | The AI is instructed to use only facts in the document and say when something is not mentioned; rule-based extraction cross-checks dates and amounts. |

## 6. Constraints and assumptions
Free AI tiers have per-minute and daily limits; an internet connection is needed for AI features and the first OCR model
download. OCR quality depends on image quality. The AI can make mistakes, so the original document is always shown
next to the explanation.

## 7. Use cases (summary)
**Actors:** Citizen/User (primary); Gemini/Groq AI API and Tesseract.js/pdf.js (supporting systems).
Main use cases: Upload PDF/image («include» Extract text with OCR) · Paste text («extend» Correct text & re-analyse) ·
View simple summary («extend» Listen) · View key information («extend» Add deadline reminder) · Ask questions
(«extend» Ask by voice) · Export summary as PDF («extend» Download .txt / Print) · Open sample document ·
View/delete history · Turn Demo mode on/off. See `docs/diagrams/use-case.png` and `docs/diagrams/architecture.png`.
