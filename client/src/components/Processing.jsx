import { LoaderCircle, ScanText, Sparkles } from 'lucide-react';
import { Card } from './ui.jsx';

export default function Processing({ step, message, progress, fileName }) {
  const steps = [
    { id: 'read', label: 'Reading document (pdf.js / OCR)', icon: ScanText },
    { id: 'ai', label: 'Explaining in simple words (AI)', icon: Sparkles },
  ];
  return (
    <div className="mx-auto max-w-xl px-4 py-16" data-testid="processing">
      <Card className="p-8 text-center">
        <LoaderCircle className="mx-auto mb-4 h-10 w-10 animate-spin text-brand-600" />
        <p className="text-lg font-bold text-slate-900">Please wait…</p>
        <p className="urdu-inline text-brand-700">براہ کرم انتظار کریں</p>
        {fileName && <p className="mt-1 truncate text-sm text-slate-500">{fileName}</p>}
        <ul className="mt-6 space-y-3 text-left">
          {steps.map((s) => {
            const active = s.id === step;
            const done = step === 'ai' && s.id === 'read';
            return (
              <li key={s.id} className={`flex items-center gap-3 rounded-xl border p-3 ${active ? 'border-brand-500 bg-brand-50' : 'border-slate-200'} ${done ? 'opacity-60' : ''}`}>
                <s.icon className={`h-5 w-5 ${active ? 'text-brand-700' : 'text-slate-400'}`} />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-700">{s.label} {done && '✓'}</p>
                  {active && message && <p className="text-xs text-slate-500">{message}</p>}
                  {active && progress != null && (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-slate-400">First OCR run downloads the language model (~10–15 MB), later runs are faster.</p>
      </Card>
    </div>
  );
}
