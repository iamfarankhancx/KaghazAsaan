// Module 5: export the summary as a PDF.
// Each block marked [data-pdf-block] is turned into an image by html-to-image and stacked onto A4 pages with jsPDF.
// html-to-image draws the HTML with the browser's OWN text engine (SVG foreignObject), so Urdu Nastaliq
// joining and right-to-left order look exactly like on screen. (jsPDF text alone cannot shape Urdu.)
import { jsPDF } from 'jspdf';
import { toCanvas, getFontEmbedCSS } from 'html-to-image';


const URDU_FONT = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Urdu Typesetting", serif';

/**
 * Draw Urdu paragraphs on a canvas ourselves (right-to-left, word-wrapped).
 * The browser's canvas text engine does the Nastaliq shaping and bidi, so the result is
 * exactly correct and does not depend on DOM-capture libraries.
 * items: [{ text, size?, bold?, color?, gap? }]
 */
export async function renderUrduCanvas(items, cssWidth = 700, scale = 2) {
  await Promise.all([
    document.fonts?.load(`400 20px ${URDU_FONT}`, 'اردو'),
    document.fonts?.load(`700 20px ${URDU_FONT}`, 'اردو'),
  ]);
  const W = cssWidth * scale;
  const pad = 4 * scale;
  const measure = document.createElement('canvas').getContext('2d');
  const laid = [];
  let H = pad;
  for (const it of items) {
    const size = (it.size || 15) * scale;
    const font = `${it.bold ? 700 : 400} ${size}px ${URDU_FONT}`;
    measure.font = font;
    measure.direction = 'rtl';
    const lineH = size * 2.3;
    const lines = [];
    let cur = '';
    for (const word of String(it.text).split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${word}` : word;
      if (measure.measureText(t).width > W - pad * 2 && cur) { lines.push(cur); cur = word; } else cur = t;
    }
    if (cur) lines.push(cur);
    laid.push({ ...it, font, lineH, lines });
    H += lines.length * lineH + (it.gap ?? 4) * scale;
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.ceil(H + pad);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  let y = pad;
  for (const it of laid) {
    ctx.font = it.font;
    ctx.fillStyle = it.color || '#1e293b';
    for (const line of it.lines) {
      ctx.fillText(line, W - pad, y + it.lineH / 2);
      y += it.lineH;
    }
    if (it.rule) { ctx.fillStyle = '#e2e8f0'; ctx.fillRect(pad, y - 2 * scale, W - pad * 2, 1 * scale); }
    y += (it.gap ?? 4) * scale;
  }
  return canvas;
}

export async function exportElementToPdf(root, filename = 'KaghazAsaan-summary.pdf', onProgress = () => {}) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const usableW = pageW - margin * 2;
  let y = margin;

  const blocks = [...root.querySelectorAll('[data-pdf-block]')];
  if (!blocks.length) blocks.push(root);
  await document.fonts?.ready;
  const fontEmbedCSS = await getFontEmbedCSS(root); // embed Inter + Noto Nastaliq Urdu once for all blocks

  for (let i = 0; i < blocks.length; i++) {
    onProgress((i + 1) / blocks.length);
    const urdu = blocks[i].dataset.urdu;
    const canvas = urdu
      ? await renderUrduCanvas(JSON.parse(urdu), blocks[i].offsetWidth || 700)
      : await toCanvas(blocks[i], { pixelRatio: 2, backgroundColor: '#ffffff', fontEmbedCSS, cacheBust: false });
    const ratio = usableW / canvas.width;
    let hMm = canvas.height * ratio;

    if (hMm <= pageH - margin * 2) {
      if (y + hMm > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', margin, y, usableW, hMm);
      y += hMm + 3;
    } else {
      // very tall block: slice it across pages
      const sliceHpx = Math.floor((pageH - margin * 2) / ratio);
      for (let top = 0; top < canvas.height; top += sliceHpx) {
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = Math.min(sliceHpx, canvas.height - top);
        part.getContext('2d').drawImage(canvas, 0, top, canvas.width, part.height, 0, 0, canvas.width, part.height);
        if (y > margin) {
          pdf.addPage();
          y = margin;
        }
        hMm = part.height * ratio;
        pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, y, usableW, hMm);
        y += hMm + 3;
      }
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text('KaghazAsaan - for understanding only, not legal advice.', margin, pageH - 5);
    pdf.text(`Page ${p} of ${pages}`, pageW - margin, pageH - 5, { align: 'right' });
  }
  pdf.save(filename);
  return pages;
}

/** Plain-text export (always works, no rendering needed). */
export function downloadText(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** .ics calendar file for a deadline (works with Google/Outlook/phone calendars). */
export function deadlineIcs(title, iso, description = '') {
  const d = iso.replace(/-/g, '');
  const esc = (s) => String(s).replace(/[,;\\]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KaghazAsaan//EN', 'BEGIN:VEVENT',
    `UID:${d}-${Math.random().toString(36).slice(2)}@kaghazasaan`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(description)}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function buildPlainReport(doc, analysis, lang = 'both') {
  const en = lang !== 'ur';
  const ur = lang !== 'en';
  const lines = [`KaghazAsaan - Document Summary`, `Document: ${analysis.title}`, `Type: ${analysis.documentType}`, `Urgency: ${analysis.urgency}`, ''];
  if (analysis.keyFacts?.length) lines.push('AT A GLANCE', ...analysis.keyFacts.map((f) => `- ${[en && f.label_en, ur && f.label_ur].filter(Boolean).join(' / ')}: ${f.value}`), '');
  if (en) lines.push('SUMMARY (English)', analysis.summary_en, '', 'KEY POINTS', ...analysis.keyPoints_en.map((p) => `- ${p}`), '', 'WHAT TO DO', ...analysis.actions_en.map((p, i) => `${i + 1}. ${p}`), '');
  if (ur && analysis.summary_ur) lines.push('خلاصہ (اردو)', analysis.summary_ur, '', ...analysis.keyPoints_ur.map((p) => `- ${p}`), '', ...analysis.actions_ur.map((p, i) => `${i + 1}. ${p}`), '');
  lines.push('DATES & DEADLINES', ...analysis.dates.map((d) => `- ${d.label}: ${d.date}${d.isDeadline ? ' (deadline)' : ''}`), '');
  lines.push('AMOUNTS', ...analysis.amounts.map((a) => `- ${a.label}: ${a.amount}`), '');
  lines.push('PARTIES', ...analysis.parties.map((p) => `- ${p.name}${p.role ? ` (${p.role})` : ''}`), '');
  lines.push('DUTIES', ...analysis.duties.map((d) => `- ${d.who ? d.who + ': ' : ''}${d.what}${d.deadline ? ` [${d.deadline}]` : ''}`), '');
  lines.push('Disclaimer: For understanding only, not legal advice.', `Generated: ${new Date().toLocaleString()}`);
  return lines.join('\n');
}
