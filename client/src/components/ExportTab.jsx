import { useRef, useState } from 'react';
import Bidi, { fixUrduNumbers } from './Bidi.jsx';
import { FileDown, FileText, Printer } from 'lucide-react';
import { Button, Segmented, Notice } from './ui.jsx';
import { exportElementToPdf, downloadText, buildPlainReport } from '../lib/exportPdf.js';

const safeName = (s) => String(s).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'document';

export default function ExportTab({ doc, analysis, messages }) {
  const ref = useRef(null);
  const [lang, setLang] = useState(analysis.summary_ur ? 'both' : 'en');
  const [includeChat, setIncludeChat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const showEn = lang !== 'ur';
  const showUr = lang !== 'en' && analysis.summary_ur;

  const pdf = async () => {
    setBusy(true);
    setDone('');
    try {
      const pages = await exportElementToPdf(ref.current, `KaghazAsaan-${safeName(analysis.title)}.pdf`);
      setDone(`PDF downloaded (${pages} page${pages > 1 ? 's' : ''}).`);
    } catch (e) {
      setDone(`Could not create PDF: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const H = ({ children, ur }) => <h3 className={`mb-1 border-b border-slate-200 pb-1 font-bold text-emerald-800 ${ur ? 'urdu text-[15px]' : 'text-[13px] uppercase tracking-wide'}`}>{children}</h3>;

  return (
    <div className="space-y-4" data-testid="export">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={lang} onChange={setLang} size="md" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو', urdu: true }, { value: 'both', label: 'Both' }]} />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={includeChat} onChange={(e) => setIncludeChat(e.target.checked)} disabled={!messages.length} /> Include Q&amp;A chat ({messages.filter((m) => m.role === 'user').length})
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button icon={FileDown} onClick={pdf} loading={busy} data-testid="export-pdf">Download PDF</Button>
        <Button variant="secondary" icon={FileText} onClick={() => downloadText(buildPlainReport(doc, analysis, lang), `KaghazAsaan-${safeName(analysis.title)}.txt`)}>Download .txt</Button>
        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
      </div>
      {done && <Notice tone={done.startsWith('Could') ? 'error' : 'success'}>{done}</Notice>}

      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Preview</p>
      <div className="scroll-thin max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
        <div ref={ref} className="mx-auto w-full max-w-[720px] bg-white p-6 text-slate-800" data-testid="export-preview">
          <div data-pdf-block className="pb-3">
            <div className="flex items-center gap-3 border-b-4 border-emerald-700 pb-3">
              <img src="/logo.svg" alt="" className="h-10 w-10" />
              <div className="flex-1">
                <p className="text-xl font-extrabold text-slate-900">KaghazAsaan <span className="urdu-inline text-base text-emerald-700">کاغذ آسان</span></p>
                <p className="text-xs text-slate-500">Document summary · generated {new Date().toLocaleDateString()}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${analysis.urgency === 'high' ? 'bg-red-100 text-red-700' : analysis.urgency === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{analysis.urgency} urgency</span>
            </div>
            <p className="mt-3 text-lg font-bold">{analysis.title}</p>
            <p className="text-sm text-slate-500">{analysis.documentType}</p>
          </div>

          {analysis.keyFacts?.length > 0 && (
            <div data-pdf-block className="py-2">
              <H>At a glance</H>
              <table className="w-full text-sm"><tbody>
                {analysis.keyFacts.map((f, i) => (
                  <tr key={i} className="border-b border-slate-100 align-top">
                    <td className="w-[42%] py-1 pr-2 text-slate-500">{showEn && f.label_en}{showUr && f.label_ur && <span className="urdu-inline text-emerald-800">{showEn && ' · '}{f.label_ur}</span>}</td>
                    <td className="py-1 font-semibold" dir="auto"><Bidi text={f.value} /></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          )}
          {showEn && (
            <div data-pdf-block className="py-2">
              <H>Summary (English)</H>
              <p className="text-sm leading-relaxed">{analysis.summary_en}</p>
              {analysis.actions_en.length > 0 && (<><p className="mt-2 text-sm font-semibold">What to do:</p><ol className="list-decimal pl-5 text-sm">{analysis.actions_en.map((a, i) => <li key={i}>{a}</li>)}</ol></>)}
            </div>
          )}
          {showUr && (
            <div
              data-pdf-block
              data-urdu={JSON.stringify([
                { text: 'خلاصہ (اردو)', size: 15, bold: true, color: '#065f46', rule: true, gap: 6 },
                { text: fixUrduNumbers(analysis.summary_ur), size: 14 },
                ...(analysis.actions_ur.length ? [{ text: 'آپ کو کیا کرنا ہے:', size: 14, bold: true, gap: 0 }] : []),
                ...analysis.actions_ur.map((a, i) => ({ text: `${i + 1}۔ ${fixUrduNumbers(a)}`, size: 13, gap: 0 })),
              ])}
              className="py-2"
            >
              <H ur>خلاصہ (اردو)</H>
              <p className="urdu text-[15px]"><Bidi text={analysis.summary_ur} /></p>
              {analysis.actions_ur.length > 0 && (<><p className="urdu mt-1 text-sm font-semibold">آپ کو کیا کرنا ہے:</p><ol className="urdu list-decimal pr-6 text-sm">{analysis.actions_ur.map((a, i) => <li key={i}><Bidi text={a} /></li>)}</ol></>)}
            </div>
          )}

          <div data-pdf-block className="py-2">
            <H>Dates &amp; deadlines</H>
            <table className="w-full text-sm"><tbody>
              {analysis.dates.map((d, i) => (
                <tr key={i} className="border-b border-slate-100"><td className="py-1 pr-2 font-semibold whitespace-nowrap">{d.date}</td><td className="py-1">{d.label}{d.isDeadline && <b className="text-red-600"> · DEADLINE</b>}</td></tr>
              ))}
            </tbody></table>
          </div>
          <div data-pdf-block className="grid grid-cols-2 gap-4 py-2">
            <div>
              <H>Amounts</H>
              <ul className="text-sm">{analysis.amounts.map((a, i) => <li key={i} className="py-0.5"><b>{a.amount}</b> — {a.label}</li>)}</ul>
            </div>
            <div>
              <H>Parties</H>
              <ul className="text-sm">{analysis.parties.map((p, i) => <li key={i} className="py-0.5"><b>{p.name}</b>{p.role && ` — ${p.role}`}</li>)}</ul>
            </div>
          </div>
          {analysis.duties.length > 0 && (
            <div data-pdf-block className="py-2">
              <H>Duties</H>
              <table className="w-full text-sm"><tbody>
                {analysis.duties.map((d, i) => (
                  <tr key={i} className="border-b border-slate-100 align-top"><td className="py-1 pr-2 font-semibold">{d.who || '—'}</td><td className="py-1 pr-2">{d.what}</td><td className="py-1 whitespace-nowrap">{d.deadline}</td></tr>
                ))}
              </tbody></table>
            </div>
          )}
          {includeChat && messages.length > 0 && (
            <div data-pdf-block className="py-2">
              <H>Questions &amp; answers</H>
              {messages.map((m, i) => (
                <p key={i} className={`py-0.5 text-sm ${/[\u0600-\u06FF]/.test(m.content) ? 'urdu' : ''}`}><b>{m.role === 'user' ? 'Q: ' : 'A: '}</b><Bidi text={m.content} /></p>
              ))}
            </div>
          )}
          <div data-pdf-block className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
            Disclaimer: This summary is generated by AI for understanding only and is not legal advice. Always check the original document. <span className="urdu-inline">یہ قانونی مشورہ نہیں ہے۔</span>
          </div>
        </div>
      </div>
    </div>
  );
}
