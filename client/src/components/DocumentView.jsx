import { useMemo, useState } from 'react';
import { Eye, Pencil, Image, RefreshCw } from 'lucide-react';
import { Card, Tabs, Button } from './ui.jsx';
import { highlightRanges } from '../lib/extract.js';

function Highlighted({ text, terms }) {
  const parts = useMemo(() => {
    const ranges = highlightRanges(text, terms);
    const out = [];
    let pos = 0;
    ranges.forEach((r, i) => {
      if (r.index > pos) out.push(text.slice(pos, r.index));
      out.push(<mark key={i} className={`hl-${r.type}`} title={r.type}>{text.slice(r.index, r.end)}</mark>);
      pos = r.end;
    });
    out.push(text.slice(pos));
    return out;
  }, [text, terms]);
  // Urdu style only when most letters are Urdu; every line still picks its own direction (mixed documents).
  const letters = text.slice(0, 3000).replace(/[^\p{L}]/gu, '');
  const isUrdu = (letters.match(/[\u0600-\u06FF]/g) || []).length > letters.length * 0.5;
  return (
    <div
      data-testid="doc-text"
      className={`whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700 ${isUrdu ? 'urdu' : ''}`}
      style={{ unicodeBidi: 'plaintext', textAlign: 'start', ...(isUrdu ? {} : { fontFamily: "Inter, 'Noto Nastaliq Urdu', sans-serif" }) }}
    >
      {parts}
    </div>
  );
}

export default function DocumentView({ doc, terms, onReanalyze, busy }) {
  const [tab, setTab] = useState('text');
  const [draft, setDraft] = useState(doc.text);
  const changed = draft.trim() !== doc.text.trim();
  const tabs = [
    { id: 'text', label: 'Highlighted', icon: Eye },
    { id: 'edit', label: 'Edit text', icon: Pencil },
    ...(doc.previews?.length ? [{ id: 'original', label: 'Original', icon: Image }] : []),
  ];
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-slate-100 p-3">
        <Tabs tabs={tabs} active={tab} onChange={setTab} />
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span><mark className="hl-date">date</mark></span>
          <span><mark className="hl-amount">amount</mark></span>
          <span><mark className="hl-duty">duty / deadline word</mark></span>
          <span><mark className="hl-party">party</mark></span>
          <span className="ml-auto">{doc.method} · {doc.text.length.toLocaleString()} chars</span>
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-4" style={{ maxHeight: '70vh' }}>
        {tab === 'text' && <Highlighted text={doc.text} terms={terms} />}
        {tab === 'edit' && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">OCR can make mistakes. Fix the text here, then re-analyse.</p>
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={22} className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs focus:border-brand-500 focus:outline-none" />
            <Button icon={RefreshCw} disabled={!changed} loading={busy} onClick={() => onReanalyze(draft)}>Re-analyse corrected text</Button>
          </div>
        )}
        {tab === 'original' && (
          <div className="space-y-3">
            {doc.previews.map((src, i) => <img key={i} src={src} alt={`Page ${i + 1}`} className="w-full rounded-lg border border-slate-200" />)}
          </div>
        )}
      </div>
    </Card>
  );
}
