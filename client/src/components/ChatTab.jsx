import { useEffect, useRef, useState } from 'react';
import { RichText, plainText } from './Bidi.jsx';
import { Send, Mic, Bot, User, Volume2, LoaderCircle, Trash2 } from 'lucide-react';
import { Button, Badge, Segmented } from './ui.jsx';
import { canListen, listen, speak } from '../lib/speech.js';
import { SUGGESTED_QUESTIONS } from '../data/samples.js';

const isUrdu = (s) => /[\u0600-\u06FF]/.test(s);
const PROVIDER = { gemini: 'Gemini', groq: 'Groq · Llama', demo: 'Demo (saved)', offline: 'Offline search' };

export default function ChatTab({ messages, onAsk, onClear, busy, sample }) {
  const [q, setQ] = useState('');
  const [micLang, setMicLang] = useState('ur');
  const [listening, setListening] = useState(false);
  const stopRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, busy]);

  const suggestions = sample ? sample.qa.map((x) => x.q) : [...SUGGESTED_QUESTIONS.en.slice(0, 3), ...SUGGESTED_QUESTIONS.ur.slice(0, 1), SUGGESTED_QUESTIONS.roman[0]];

  const submit = (text) => {
    const t = (text ?? q).trim();
    if (!t || busy) return;
    onAsk(t);
    setQ('');
  };

  const mic = () => {
    if (listening) { stopRef.current?.(); return; }
    setListening(true);
    stopRef.current = listen(micLang, (t) => setQ(t), () => setListening(false), () => setListening(false));
  };

  return (
    <div className="flex h-full flex-col" data-testid="chat">
      <div className="scroll-thin flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '52vh', minHeight: 260 }}>
        {!messages.length && (
          <div className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">
            <p className="font-semibold">Ask anything about this document</p>
            <p>You can type in English, اردو or Roman Urdu. Answers come only from the document.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 fade-up ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${m.role === 'user' ? 'bg-slate-200 text-slate-600' : 'bg-brand-700 text-white'}`}>
              {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </span>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-slate-800 text-white' : m.error ? 'bg-red-50 text-red-800' : 'bg-slate-100 text-slate-800'}`}>
              <p className={`whitespace-pre-wrap ${isUrdu(m.content) ? 'urdu text-[15px]' : ''}`}><RichText text={m.content} /></p>
              {m.role === 'assistant' && !m.error && (
                <div className="mt-1.5 flex items-center gap-2">
                  {m.provider && <Badge tone={m.provider === 'offline' ? 'medium' : 'brand'}>{PROVIDER[m.provider] || m.provider}</Badge>}
                  <button onClick={() => speak(plainText(m.content), isUrdu(m.content) ? 'ur' : 'en')} className="text-slate-400 hover:text-brand-700" aria-label="Read aloud"><Volume2 className="h-3.5 w-3.5" /></button>
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Thinking…</div>
        )}
        <div ref={endRef} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} data-suggest={s} onClick={() => submit(s)} disabled={busy} className={`rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 hover:border-brand-500 hover:text-brand-700 ${isUrdu(s) ? 'urdu-inline' : ''}`}>
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-3 flex items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-testid="chat-input"
          dir="auto"
          placeholder="Type your question… / اپنا سوال لکھیں"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        {canListen && (
          <button type="button" onClick={mic} title={`Speak (${micLang === 'ur' ? 'Urdu' : 'English'})`} className={`rounded-xl border p-2.5 ${listening ? 'animate-pulse border-red-300 bg-red-50 text-red-600' : 'border-slate-300 text-slate-500 hover:bg-slate-50'}`}>
            <Mic className="h-4 w-4" />
          </button>
        )}
        <Button type="submit" icon={Send} disabled={!q.trim() || busy} data-testid="chat-send">Ask</Button>
      </form>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
        {canListen ? (
          <span className="flex items-center gap-2">Voice input: <Segmented value={micLang} onChange={setMicLang} options={[{ value: 'ur', label: 'اردو', urdu: true }, { value: 'en', label: 'English' }]} /></span>
        ) : <span />}
        {messages.length > 0 && <button onClick={onClear} className="inline-flex items-center gap-1 hover:text-red-600"><Trash2 className="h-3 w-3" /> Clear chat</button>}
      </div>
    </div>
  );
}
