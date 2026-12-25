import { Zap, House, Landmark, History, Trash2, FileText, ScanText, Sparkles, MessageCircle, FileDown } from 'lucide-react';
import { Card, Badge } from './ui.jsx';
import { SAMPLES } from '../data/samples.js';

const ICONS = { zap: Zap, home: House, landmark: Landmark };

export function SampleDocs({ onOpen }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-bold text-slate-900">Try a sample document</h2>
      <p className="mb-4 text-sm text-slate-500">Fictional examples — work even in Demo mode without internet.</p>
      <div className="grid gap-3">
        {SAMPLES.map((s) => {
          const I = ICONS[s.icon] || FileText;
          return (
            <button
              key={s.id}
              data-sample={s.id}
              onClick={() => onOpen(s)}
              className="group flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-500 hover:bg-brand-50"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 group-hover:bg-brand-100 group-hover:text-brand-700">
                <I className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-800">{s.name}</span>
                <span className="urdu-inline block truncate text-xs text-slate-500">{s.nameUr}</span>
              </span>
              <Badge tone={s.analysis.urgency}>{s.analysis.urgency}</Badge>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function HistoryList({ items, onOpen, onRemove, onClear }) {
  if (!items.length) return null;
  return (
    <Card className="p-5" data-testid="history">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><History className="h-5 w-5" /> Recent documents</h2>
        <button onClick={onClear} className="text-xs text-slate-400 hover:text-red-600">Clear all</button>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-2">
            <button onClick={() => onOpen(d)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm font-medium text-slate-800 hover:text-brand-700">{d.analysis?.title || d.name}</span>
              <span className="text-xs text-slate-400">{new Date(d.updatedAt).toLocaleString()} · {d.analysis?.documentType}</span>
            </button>
            <button onClick={() => onRemove(d.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const STEPS = [
  { icon: ScanText, title: 'Upload & OCR', ur: 'تصویر سے متن', text: 'PDF or photo is read in your browser with pdf.js and Tesseract.js.' },
  { icon: Sparkles, title: 'Simple summary', ur: 'آسان خلاصہ', text: 'AI explains it in plain English and simple Urdu.' },
  { icon: Landmark, title: 'Key information', ur: 'اہم معلومات', text: 'Dates, deadlines, amounts, parties and duties are pulled out.' },
  { icon: MessageCircle, title: 'Ask questions', ur: 'سوال پوچھیں', text: 'Chat in Urdu, Roman Urdu or English about the document.' },
  { icon: FileDown, title: 'Export PDF', ur: 'پی ڈی ایف', text: 'Download the summary to share or print.' },
];

export function HowItWorks() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {STEPS.map((s, i) => (
        <div key={s.title} className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><s.icon className="h-4 w-4" /></span>
            <span className="text-xs font-bold text-slate-400">STEP {i + 1}</span>
          </div>
          <p className="font-semibold text-slate-800">{s.title} <span className="urdu-inline text-xs font-normal text-brand-700">· {s.ur}</span></p>
          <p className="text-sm text-slate-500">{s.text}</p>
        </div>
      ))}
    </div>
  );
}
