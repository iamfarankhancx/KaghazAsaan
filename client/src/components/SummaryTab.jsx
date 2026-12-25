import { useState } from 'react';
import Bidi from './Bidi.jsx';
import { Volume2, Square, Copy, Check, ListChecks, Sparkles, TriangleAlert, BookOpen, ClipboardList } from 'lucide-react';
import { Button, Segmented, Notice, Badge } from './ui.jsx';
import { speak, stopSpeaking, canSpeak, hasVoiceFor } from '../lib/speech.js';

const URGENCY = {
  high: { en: 'Urgent — action needed soon', ur: 'فوری توجہ ضروری ہے', cls: 'bg-red-50 border-red-200 text-red-800' },
  medium: { en: 'Important — read carefully', ur: 'اہم — غور سے پڑھیں', cls: 'bg-amber-50 border-amber-200 text-amber-900' },
  low: { en: 'For information', ur: 'معلومات کے لیے', cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
};

function Section({ lang, analysis }) {
  const ur = lang === 'ur';
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const summary = ur ? analysis.summary_ur : analysis.summary_en;
  const points = ur ? analysis.keyPoints_ur : analysis.keyPoints_en;
  const actions = ur ? analysis.actions_ur : analysis.actions_en;
  const voiceMissing = ur && canSpeak && !hasVoiceFor('ur');

  if (ur && !summary) {
    return (
      <Notice tone="warn" icon={TriangleAlert}>
        Urdu explanation needs the AI (offline mode only gives an English extract). Add a free Gemini/Groq key in <code>server/.env</code> or open a sample in Demo mode.
      </Notice>
    );
  }

  const toggleSpeak = () => {
    if (speaking) { stopSpeaking(); setSpeaking(false); return; }
    if (speak([summary, ...actions].join('. '), ur ? 'ur' : 'en', () => setSpeaking(false))) setSpeaking(true);
  };
  const copy = async () => {
    await navigator.clipboard?.writeText([summary, '', ...points.map((p) => `• ${p}`), '', ...actions.map((a, i) => `${i + 1}. ${a}`)].join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-5 fade-up" data-testid={`summary-${lang}`}>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className={`flex items-center gap-2 text-sm font-bold text-slate-500 ${ur ? 'urdu-inline' : 'uppercase tracking-wide'}`}><Sparkles className="h-4 w-4 text-brand-600" /> {ur ? 'آسان خلاصہ' : 'In simple words'}</h3>
          <div className="flex gap-1">
            {canSpeak && <Button size="sm" variant="ghost" icon={speaking ? Square : Volume2} onClick={toggleSpeak} title="Listen">{speaking ? 'Stop' : 'Listen'}</Button>}
            <Button size="sm" variant="ghost" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
          </div>
        </div>
        <p className={`rounded-xl bg-slate-50 p-4 text-[15px] text-slate-800 ${ur ? 'urdu text-[17px]' : 'leading-relaxed'}`}><Bidi text={summary} /></p>
        {voiceMissing && <p className="mt-1 text-xs text-slate-400">No Urdu voice installed in this browser — the reader may use a different voice.</p>}
      </div>
      {points.length > 0 && (
        <div>
          <h3 className={`mb-2 text-sm font-bold text-slate-500 ${ur ? 'urdu-inline text-right' : 'uppercase tracking-wide'}`}>{ur ? 'اہم نکات' : 'Key points'}</h3>
          <ul className={`space-y-1.5 ${ur ? 'urdu' : ''}`}>
            {points.map((p, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-700">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /> <span><Bidi text={p} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {actions.length > 0 && (
        <div>
          <h3 className={`mb-2 flex items-center gap-2 text-sm font-bold text-slate-500 ${ur ? 'urdu-inline flex-row-reverse' : 'uppercase tracking-wide'}`}><ListChecks className="h-4 w-4 text-brand-600" /> {ur ? 'آپ کو کیا کرنا ہے' : 'What you should do'}</h3>
          <ol className={`space-y-2 ${ur ? 'urdu' : ''}`}>
            {actions.map((a, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                <span><Bidi text={a} /></span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** The few facts that matter most (roll number, test date, due date, amount ...), shown first. */
function KeyFacts({ facts, lang }) {
  if (!facts?.length) return null;
  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4" data-testid="key-facts">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-brand-800">
        <ClipboardList className="h-4 w-4" /> <span className="uppercase tracking-wide">At a glance</span>
        <span className="text-brand-300">·</span><span className="urdu-inline font-normal" dir="rtl">ایک نظر میں</span>
      </h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        {facts.map((f, i) => (
          <div key={i} className="min-w-0 rounded-lg bg-white px-3 py-2 shadow-sm ring-1 ring-brand-100">
            <dt className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11px] font-semibold text-slate-500">
              {lang !== 'ur' && <span className="uppercase tracking-wide">{f.label_en}</span>}
              {lang !== 'en' && f.label_ur && <span className="urdu-inline text-[13px] font-normal text-brand-800" dir="rtl">{f.label_ur}</span>}
            </dt>
            <dd className="mt-0.5 break-words text-[15px] font-semibold text-slate-900" dir="auto"><Bidi text={f.value} /></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function SummaryTab({ analysis }) {
  const [lang, setLang] = useState('both');
  const u = URGENCY[analysis.urgency] || URGENCY.medium;
  return (
    <div className="space-y-4">
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 ${u.cls}`}>
        <span className="flex items-center gap-2 text-sm font-semibold"><TriangleAlert className="h-4 w-4" /> {u.en}</span>
        <span className="urdu-inline text-sm">{u.ur}</span>
      </div>
      <div className="flex items-center justify-between">
        <Segmented
          size="md"
          value={lang}
          onChange={setLang}
          options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو', urdu: true }, { value: 'both', label: 'Both / دونوں' }]}
        />
        {analysis.offline && <Badge tone="medium">Offline basic mode</Badge>}
      </div>
      <KeyFacts facts={analysis.keyFacts} lang={lang} />
      {lang === 'both' ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Section lang="en" analysis={analysis} />
          <Section lang="ur" analysis={analysis} />
        </div>
      ) : (
        <Section key={lang} lang={lang} analysis={analysis} />
      )}
      {analysis.difficultTerms?.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500"><BookOpen className="h-4 w-4 text-brand-600" /> Difficult words explained</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {analysis.difficultTerms.map((t, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">{t.term}</p>
                <p className="text-sm text-slate-600">{t.meaning_en}</p>
                {t.meaning_ur && <p className="urdu text-sm text-brand-800"><Bidi text={t.meaning_ur} /></p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
