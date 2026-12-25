import { Wifi, WifiOff, FlaskConical, ShieldCheck } from 'lucide-react';

export default function Header({ health, demoMode, onToggleDemo, onHome }) {
  const ai = health?.aiAvailable;
  const status = health == null
    ? { tone: 'bg-slate-100 text-slate-500', icon: WifiOff, text: 'Checking server…' }
    : health.error
      ? { tone: 'bg-red-50 text-red-700', icon: WifiOff, text: 'Server offline' }
      : demoMode
        ? { tone: 'bg-violet-50 text-violet-700', icon: FlaskConical, text: 'Using saved sample outputs' }
        : ai
          ? { tone: 'bg-emerald-50 text-emerald-700', icon: Wifi, text: `AI: ${health.providers.map((p) => (p === 'gemini' ? 'Gemini' : 'Groq')).join(' + ')}` }
          : { tone: 'bg-amber-50 text-amber-800', icon: WifiOff, text: 'No API key – offline mode' };
  const S = status.icon;
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur no-print">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        <button onClick={onHome} className="flex items-center gap-3 text-left" data-testid="logo">
          <img src="/logo.svg" alt="" className="h-10 w-10" />
          <div className="leading-tight">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">KaghazAsaan</span>
              <span className="urdu-inline hidden text-sm text-brand-700 sm:inline">کاغذ آسان</span>
            </div>
            <p className="text-xs text-slate-500">Official Document Simplifier</p>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <span data-testid="ai-status" className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold sm:inline-flex ${status.tone}`}>
            <S className="h-3.5 w-3.5" />
            {status.text}
          </span>
          <label className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50" title="Use saved sample outputs (works without internet or API quota)">
            <input type="checkbox" className="peer sr-only" checked={demoMode} onChange={(e) => onToggleDemo(e.target.checked)} data-testid="demo-toggle" />
            <span className="relative h-4 w-7 rounded-full bg-slate-300 transition peer-checked:bg-violet-600 after:absolute after:left-0.5 after:top-0.5 after:h-3 after:w-3 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-3" />
            Demo<span className="hidden sm:inline"> mode</span>
          </label>
        </div>
      </div>
      <div className="border-t border-amber-100 bg-amber-50/70">
        <p className="mx-auto flex max-w-7xl items-center gap-1.5 px-4 py-1 text-[11px] text-amber-900">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> For understanding only — not legal advice.{' '}
          <span className="urdu-inline hidden sm:inline">صرف سمجھنے کے لیے، قانونی مشورہ نہیں</span>
        </p>
      </div>
    </header>
  );
}
