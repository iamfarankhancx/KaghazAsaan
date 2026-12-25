import { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import UploadPanel from './components/UploadPanel.jsx';
import { SampleDocs, HistoryList, HowItWorks } from './components/HomeExtras.jsx';
import Processing from './components/Processing.jsx';
import Workspace from './components/Workspace.jsx';
import { api } from './lib/api.js';
import { extractText } from './lib/ocr.js';
import { offlineAnalysis, offlineAnswer, tokenize } from './lib/offline.js';
import { cache, history as historyStore, settings as settingsStore } from './lib/storage.js';
import { findSampleByText } from './data/samples.js';

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Find a saved demo answer for a question about a sample document. */
function demoAnswer(sample, question) {
  if (!sample) return null;
  const q = new Set(tokenize(question));
  let best = null;
  let bestScore = 0;
  for (const item of sample.qa) {
    if (item.q.trim().toLowerCase() === question.trim().toLowerCase()) return item.a;
    const t = new Set(tokenize(item.q));
    const inter = [...q].filter((w) => t.has(w)).length;
    const score = inter / Math.max(1, new Set([...q, ...t]).size);
    if (score > bestScore) { bestScore = score; best = item; }
  }
  return bestScore >= 0.5 ? best.a : null;
}

export default function App() {
  const [health, setHealth] = useState(null);
  const [settings, setSettings] = useState(settingsStore.get);
  const [view, setView] = useState('home'); // home | processing | workspace
  const [progress, setProgress] = useState({ step: 'read' });
  const [doc, setDoc] = useState(null);
  const [items, setItems] = useState(historyStore.list);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    api.health().then(setHealth).catch((e) => setHealth({ aiAvailable: false, providers: [], error: e.message }));
  }, []);

  const updateSettings = (s) => { setSettings(s); settingsStore.set(s); };
  const useAI = Boolean(health?.aiAvailable) && !settings.demoMode;

  const persist = useCallback((d) => { setDoc(d); setItems(historyStore.save(d)); }, []);

  /** Module 2 + 3: get the summary and key information (AI -> cache -> demo -> offline). */
  const analyse = useCallback(async (text) => {
    const sample = findSampleByText(text);
    if (!useAI && sample) return { analysis: sample.analysis, source: 'demo' };
    const cached = cache.get(text);
    if (cached) return { analysis: cached.analysis, source: 'cache', truncated: cached.truncated };
    if (useAI) {
      try {
        const r = await api.analyze(text);
        cache.set(text, r);
        return { analysis: r.analysis, source: r.provider, truncated: r.truncated };
      } catch (e) {
        if (sample) return { analysis: sample.analysis, source: 'demo', notice: `${e.message} Showing the saved demo result.` };
        return { analysis: offlineAnalysis(text), source: 'offline', notice: `${e.message} Showing a basic offline analysis instead.` };
      }
    }
    const why = health?.error ? 'Server is not reachable.' : settings.demoMode ? 'Demo mode is on.' : 'No AI key is configured on the server.';
    return { analysis: offlineAnalysis(text), source: 'offline', notice: `${why} Showing a basic offline reading of the main details (no AI) – add a free Gemini key for a full simple explanation.` };
  }, [useAI, health, settings.demoMode]);

  const openText = useCallback(async (text, meta = {}) => {
    setView('processing');
    setProgress({ step: 'ai', message: useAI ? 'Sending text to the AI…' : 'Preparing summary…' });
    const res = await analyse(text);
    persist({
      id: meta.id || newId(),
      name: meta.name || 'Pasted text',
      text,
      method: meta.method || 'pasted text',
      previews: meta.previews || [],
      chat: meta.chat || [],
      ...res,
    });
    setView('workspace');
    window.scrollTo(0, 0);
  }, [analyse, persist, useAI]);

  /** Module 1: file -> text (pdf.js / Tesseract / Gemini Vision). */
  const onFile = async (file) => {
    setError('');
    setView('processing');
    setProgress({ step: 'read', message: 'Opening file…', fileName: file.name, progress: 0 });
    try {
      const r = await extractText(file, {
        lang: settings.ocrLang,
        engine: settings.ocrEngine !== 'tesseract' && useAI && health?.vision ? 'gemini' : 'tesseract',
        onProgress: (p) => setProgress((old) => ({ ...old, step: 'read', message: p.message || (p.stage === 'ocr' ? 'Recognising text (OCR)…' : 'Loading OCR model…'), progress: p.progress })),
      });
      if (r.text.replace(/\s/g, '').length < 20) throw new Error('Could not read enough text from this file. Try a clearer photo, another OCR language, or paste the text.');
      await openText(r.text, { name: file.name, method: r.method, previews: r.previews });
    } catch (e) {
      setError(e.message || String(e));
      setView('home');
    }
  };

  const reanalyse = async (text) => {
    setBusy(true);
    const res = await analyse(text);
    persist({ ...doc, text, method: `${doc.method} (edited)`, ...res, notice: res.notice });
    setBusy(false);
  };

  /** Module 4: question-answer chat. */
  const ask = async (question) => {
    const sample = findSampleByText(doc.text);
    const withQ = { ...doc, chat: [...doc.chat, { role: 'user', content: question }] };
    setDoc(withQ);
    setChatBusy(true);
    let reply;
    if (useAI) {
      try {
        const r = await api.chat(doc.text, question, doc.chat.filter((m) => !m.error).map(({ role, content }) => ({ role, content })));
        reply = { role: 'assistant', content: r.answer, provider: r.provider };
      } catch (e) {
        const fallback = demoAnswer(sample, question) || offlineAnswer(doc.text, question);
        reply = { role: 'assistant', content: `${fallback}\n\n(${e.message})`, provider: demoAnswer(sample, question) ? 'demo' : 'offline' };
      }
    } else {
      const saved = demoAnswer(sample, question);
      reply = saved ? { role: 'assistant', content: saved, provider: 'demo' } : { role: 'assistant', content: offlineAnswer(doc.text, question), provider: 'offline' };
      await new Promise((r) => setTimeout(r, 350));
    }
    setChatBusy(false);
    persist({ ...withQ, chat: [...withQ.chat, reply] });
  };

  const home = () => { setView('home'); setError(''); };

  return (
    <div className="min-h-screen">
      <Header health={health} demoMode={settings.demoMode} onToggleDemo={(v) => updateSettings({ ...settings, demoMode: v })} onHome={home} />

      {view === 'home' && (
        <main className="mx-auto max-w-7xl px-4 py-8">
          <section className="mb-8 text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Difficult official letter? <span className="text-brand-700">Make it simple.</span>
            </h1>
            <p className="urdu mx-auto mt-1 max-w-2xl text-center text-xl text-brand-800" style={{ direction: 'rtl', textAlign: 'center' }}>مشکل سرکاری کاغذ اب آسان زبان میں</p>
            <p className="mx-auto mt-2 max-w-2xl text-slate-500">Upload a notice, bill, letter or agreement. KaghazAsaan explains it in simple English and Urdu, highlights dates, amounts and duties, and answers your questions.</p>
          </section>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <UploadPanel onFile={onFile} onText={(t) => openText(t.trim())} settings={settings} onSettings={updateSettings} visionAvailable={useAI && health?.vision} error={error} />
            <div className="space-y-5">
              <SampleDocs onOpen={(s) => openText(s.text, { name: s.name, method: 'sample document' })} />
              <HistoryList
                items={items}
                onOpen={(d) => { setDoc(d); setView('workspace'); }}
                onRemove={(id) => setItems(historyStore.remove(id))}
                onClear={() => setItems(historyStore.clear())}
              />
            </div>
          </div>
          <section className="mt-10">
            <h2 className="mb-3 text-center text-sm font-bold uppercase tracking-widest text-slate-400">How it works</h2>
            <HowItWorks />
          </section>
        </main>
      )}

      {view === 'processing' && <Processing {...progress} />}

      {view === 'workspace' && doc && (
        <Workspace
          doc={doc}
          sample={findSampleByText(doc.text)}
          onBack={home}
          onReanalyze={reanalyse}
          onAsk={ask}
          onClearChat={() => persist({ ...doc, chat: [] })}
          busy={busy}
          chatBusy={chatBusy}
        />
      )}

      <footer className="mt-10 border-t border-slate-200 py-6 text-center text-xs text-slate-400 no-print">
        KaghazAsaan · Group 12 · BS Software Engineering, 7th Semester · Built with React, pdf.js, Tesseract.js, Gemini API &amp; jsPDF · Not legal advice
      </footer>
    </div>
  );
}
