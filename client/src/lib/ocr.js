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

async function ocrImage(source, lang) {
  const worker = await getWorker(lang);
  const { data } = await worker.recognize(source);
  return { text: data.text, confidence: data.confidence };
}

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
 * options: { lang: 'eng'|'urd'|'both', engine: 'tesseract'|'gemini', onProgress }
 * returns { text, method, pages, previews: [dataURL], confidence }
 */
export async function extractText(file, { lang = 'eng', engine = 'tesseract', onProgress = () => {} } = {}) {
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
    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      let text = await pageText(page);
      if (i <= 3) previews.push((await renderPage(page, 0.6)).toDataURL('image/jpeg', 0.7));
      if (text.replace(/\s/g, '').length < 40) {
        // scanned page: render at high resolution and OCR it
        ocrPages++;
        onProgress({ stage: 'ocr', message: `OCR page ${i} of ${total}…`, progress: (i - 1) / total });
        const canvas = await renderPage(page, 2.2);
        if (engine === 'gemini') {
          const data = canvas.toDataURL('image/png');
          text = (await api.ocr('image/png', data)).text;
        } else {
          text = (await ocrImage(canvas, lang)).text;
        }
      }
      parts.push(text);
      onProgress({ stage: 'pdf', message: `Page ${i} of ${total} done`, progress: i / total });
    }
    const method = ocrPages === 0 ? 'pdf text layer' : ocrPages === total ? `OCR (${engine})` : `pdf text + OCR (${engine})`;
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
    onProgress({ stage: 'ocr', message: 'Reading text from image…', progress: 0 });
    if (engine === 'gemini') {
      const mime = /^data:(image\/[a-z]+)/.exec(dataUrl)?.[1] || 'image/png';
      const { text } = await api.ocr(mime === 'image/jpg' ? 'image/jpeg' : mime, dataUrl);
      return { text: cleanText(text), method: 'OCR (Gemini Vision)', pages: 1, previews: [dataUrl] };
    }
    const { text, confidence } = await ocrImage(dataUrl, lang);
    return { text: cleanText(text), method: 'OCR (Tesseract.js)', pages: 1, previews: [dataUrl], confidence };
  }

  throw new Error('Unsupported file. Please upload a PDF, image (PNG/JPG/WEBP) or .txt file.');
}
