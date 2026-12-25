// Fixes number direction inside Urdu (RTL) text.
// In Arabic-script text the Unicode bidi algorithm shows "05-01-2027" as "2027-01-05"
// (digits after Arabic letters become "Arabic numbers" and the hyphens are reordered).
// A Left-to-Right Mark (U+200E, invisible) before the number makes it a left-to-right run,
// which every renderer (browser DOM, canvas -> PDF export) then shows in the correct order.
const NUM = /(\d+(?:[-/.:]\d+)+)/g;

export function fixUrduNumbers(text) {
  const s = String(text ?? '');
  return /[\u0600-\u06FF]/.test(s) ? s.replace(NUM, '\u200E$1') : s;
}

export default function Bidi({ text }) {
  return fixUrduNumbers(text);
}

/** AI answers sometimes use **bold** and "* " bullets: show them nicely instead of raw stars. */
export function plainText(text) {
  return String(text ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[*-]\s+/gm, '• ');
}
export function RichText({ text }) {
  const s = fixUrduNumbers(String(text ?? '').replace(/^\s*[*-]\s+/gm, '• '));
  return s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
}
