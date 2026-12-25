// Module 1: PDF / image upload and OCR - runs fully in the browser.
// - Digital PDFs: text is read directly with pdf.js (fast, exact).
// - Scanned PDFs and images: pages are OCR'd with Tesseract.js (English + Urdu models).
// - Optional: Gemini Vision OCR through our server (better for Urdu/handwriting).
import * as pdfjs from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import { api } from './api.js';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MAX_PDF_PAGES = 15;
export const MAX_FILE_MB = 15;
export const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.webp,.bmp,.txt';

const LANGS = { eng: ['eng'], urd: ['urd'], both: ['eng', 'urd'] };

let workerPromise = null;
let workerLang = null;
let progressCb = () => {};

async function getWorker(lang) {
  if (workerPromise && workerLang === lang) return workerPromise;
  if (workerPromise) (await workerPromise).terminate();
  workerLang = lang;
  workerPromise = createWorker(LANGS[lang] || LANGS.eng, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') progressCb({ stage: 'ocr', progress: m.progress });
      else progressCb({ stage: 'loading', message: m.status, progress: m.progress });
    },
  });
  return workerPromise;
}

async function recognize(source, lang) {
  const worker = await getWorker(lang);
  // Tesseract.js reads a page as ONE text block by default (psm 6), which scrambles bill tables.
  // psm 3 = automatic page layout: finds the columns / table cells first. Much better for bills and slips.
  await worker.setParameters({ tessedit_pageseg_mode: '3' });
  const { data } = await worker.recognize(source);
  return { text: data.text, confidence: data.confidence, lang };
}

/**
 * lang 'auto': read as English first (most official papers); if Tesseract is not confident, also try Urdu and
 * keep the better result. (Running "English + Urdu" together makes English tables much worse.)
 */
async function ocrImage(source, lang) {
  if (lang !== 'auto') return recognize(source, lang);
  const en = await recognize(source, 'eng');
  if (en.confidence >= 70) return en;
  progressCb({ stage: 'ocr', message: 'Trying Urdu OCR as well…' });
  const ur = await recognize(source, 'urd');
  return ur.confidence > en.confidence ? ur : en;
}

/**
 * Read an image (data URL or canvas). engine 'gemini' = Gemini Vision through our server (much better for
 * mixed Urdu/English, stamps and photos); if that fails (no key, limit, offline) we fall back to Tesseract.
 */
async function readImage(source, { engine, lang, onProgress, fallback = true }) {
  if (engine === 'gemini') {
    try {
      const dataUrl = typeof source === 'string' ? source : source.toDataURL('image/png');
      const mime = /^data:(image\/[a-z]+)/.exec(dataUrl)?.[1] || 'image/png';
      const { text } = await api.ocr(mime === 'image/jpg' ? 'image/jpeg' : mime, dataUrl);
      if (text && text.replace(/\s/g, '').length >= 10) return { text, engine: 'Gemini Vision' };
    } catch (e) {
      onProgress({ stage: 'ocr', message: `Gemini Vision unavailable (${e.message}) – using Tesseract…` });
    }
    if (!fallback) return null;
  }
  const r = await ocrImage(source, lang);
  return { text: r.text, confidence: r.confidence, engine: 'Tesseract.js' };
}

// Urdu text taken from a PDF text layer often comes out in the wrong order; re-read such pages with vision.
const URDU = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });
}

async function renderPage(page, scale) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** Text of one PDF page, keeping line breaks. */
async function pageText(page) {
  const content = await page.getTextContent();
  let out = '';
  for (const item of content.items) {
    if (!('str' in item)) continue;
    out += item.str;
    out += item.hasEOL ? '\n' : ' ';
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}

export function cleanText(text) {
  return String(text)
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extract text from a File.
 * options: { lang: 'eng'|'urd'|'both', engine: 'tesseract'|'gemini' (falls back to tesseract), onProgress }
 * returns { text, method, pages, previews: [dataURL], confidence }
 */
export async function extractText(file, { lang = 'auto', engine = 'tesseract', onProgress = () => {} } = {}) {
  progressCb = onProgress;
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`File is larger than ${MAX_FILE_MB} MB.`);
  const name = file.name.toLowerCase();

  if (file.type === 'text/plain' || name.endsWith('.txt')) {
    return { text: cleanText(await file.text()), method: 'text file', pages: 1, previews: [] };
  }

  if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
    onProgress({ stage: 'pdf', message: 'Reading PDF…', progress: 0 });
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const total = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const parts = [];
    const previews = [];
    let ocrPages = 0;
    const used = new Set();
    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      let text = await pageText(page);
      if (i <= 3) previews.push((await renderPage(page, 0.6)).toDataURL('image/jpeg', 0.7));
      const scanned = text.replace(/\s/g, '').length < 40;
      if (scanned || (engine === 'gemini' && URDU.test(text))) {
        // scanned page (or Urdu text layer): render at high resolution and read it
        onProgress({ stage: 'ocr', message: `Reading page ${i} of ${total}…`, progress: (i - 1) / total });
        const canvas = await renderPage(page, 2.2);
        // for a page that has a text layer, keep it unless Gemini Vision reads it
        const r = await readImage(canvas, { engine, lang, onProgress, fallback: scanned });
        if (r) { text = r.text; ocrPages++; used.add(r.engine); }
      }
      parts.push(text);
      onProgress({ stage: 'pdf', message: `Page ${i} of ${total} done`, progress: i / total });
    }
    const how = [...used].join(' + ');
    const method = ocrPages === 0 ? 'pdf text layer' : ocrPages === total ? `OCR (${how})` : `pdf text + OCR (${how})`;
    return {
      text: cleanText(parts.join('\n\n')),
      method,
      pages: pdf.numPages,
      truncatedPages: pdf.numPages > MAX_PDF_PAGES,
      previews,
    };
  }

  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/.test(name)) {
    const dataUrl = await fileToDataURL(file);
    onProgress({ stage: 'ocr', message: engine === 'gemini' ? 'Reading the picture with Gemini Vision…' : 'Reading text from image…', progress: 0 });
    const r = await readImage(dataUrl, { engine, lang, onProgress });
    return { text: cleanText(r.text), method: `OCR (${r.engine})`, pages: 1, previews: [dataUrl], confidence: r.confidence };
  }

  throw new Error('Unsupported file. Please upload a PDF, image (PNG/JPG/WEBP) or .txt file.');
}
