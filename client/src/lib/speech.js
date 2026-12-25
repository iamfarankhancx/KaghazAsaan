// Web Speech API (free, built into the browser): read summaries aloud + voice questions.
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canListen = Boolean(Recognition);

export function hasVoiceFor(lang) {
  if (!canSpeak) return false;
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang));
}

/** Speak text. lang: 'en' | 'ur'. Returns false if no voice is available. */
export function speak(text, lang = 'en', onEnd = () => {}) {
  if (!canSpeak) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'ur' ? 'ur' : 'en'))
    || (lang === 'ur' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) : null);
  if (voice) u.voice = voice;
  u.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
  u.rate = 0.95;
  u.onend = onEnd;
  u.onerror = onEnd;
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (canSpeak) window.speechSynthesis.cancel();
}

/** Start voice recognition; calls onText(finalText). Returns a stop() function. */
export function listen(lang, onText, onEnd, onError) {
  if (!Recognition) return () => {};
  const r = new Recognition();
  r.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onresult = (e) => onText(e.results[0][0].transcript);
  r.onerror = (e) => onError?.(e.error);
  r.onend = onEnd;
  r.start();
  return () => r.stop();
}
