import { CalendarClock, Banknote, Users, ListChecks, CalendarPlus, ScanSearch } from 'lucide-react';
import { Badge, Empty } from './ui.jsx';
import { daysUntil, describeDays, extractDates, extractAmounts } from '../lib/extract.js';
import { deadlineIcs, downloadText } from '../lib/exportPdf.js';

function Block({ icon: Icon, title, count, children, testid }) {
  return (
    <section className="rounded-2xl border border-slate-200 p-4" data-testid={testid}>
      <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><Icon className="h-4 w-4" /></span>
        {title}
        <span className="text-sm font-normal text-slate-400">({count})</span>
      </h3>
      {count ? children : <p className="text-sm text-slate-400">Nothing found in the document.</p>}
    </section>
  );
}

function countdownTone(n) {
  if (n == null) return 'neutral';
  if (n < 0) return 'neutral';
  if (n <= 7) return 'high';
  if (n <= 30) return 'medium';
  return 'low';
}

export default function KeyInfoTab({ analysis, text, title }) {
  const dates = [...analysis.dates].sort((a, b) => (a.iso || '9999').localeCompare(b.iso || '9999'));
  const ruleDates = extractDates(text).map((d) => d.value);
  const ruleAmounts = extractAmounts(text).map((a) => a.value);

  const addToCalendar = (d) => downloadText(deadlineIcs(`${d.label} – ${title}`, d.iso, `KaghazAsaan reminder: ${d.label} (${d.date})`), `deadline-${d.iso}.ics`);

  if (!analysis.dates.length && !analysis.amounts.length && !analysis.parties.length && !analysis.duties.length) {
    return <Empty icon={ScanSearch} title="No key information found">The document may be too short, or OCR could not read it clearly. Try editing the text.</Empty>;
  }

  return (
    <div className="grid gap-4 fade-up">
      <Block icon={CalendarClock} title="Dates & deadlines" count={dates.length} testid="dates">
        <ol className="relative space-y-3 border-l-2 border-slate-100 pl-4">
          {dates.map((d, i) => {
            const n = daysUntil(d.iso);
            return (
              <li key={i} className="relative">
                <span className={`absolute -left-[23px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${d.isDeadline ? 'bg-red-500' : 'bg-slate-300'}`} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">{d.date}</span>
                  {d.isDeadline && <Badge tone="high">Deadline</Badge>}
                  {n != null && <Badge tone={countdownTone(n)}>{n < 0 ? `passed ${describeDays(n)}` : describeDays(n)}</Badge>}
                  {d.isDeadline && d.iso && n >= 0 && (
                    <button onClick={() => addToCalendar(d)} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                      <CalendarPlus className="h-3.5 w-3.5" /> Add reminder
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-600">{d.label}</p>
              </li>
            );
          })}
        </ol>
      </Block>

      <Block icon={Banknote} title="Amounts" count={analysis.amounts.length} testid="amounts">
        <div className="grid gap-2 sm:grid-cols-2">
          {analysis.amounts.map((a, i) => (
            <div key={i} className="rounded-xl bg-emerald-50 p-3">
              <p className="text-lg font-bold text-emerald-900">{a.amount}</p>
              <p className="text-sm text-emerald-800/80">{a.label}</p>
            </div>
          ))}
        </div>
      </Block>

      <Block icon={Users} title="Parties involved" count={analysis.parties.length} testid="parties">
        <ul className="grid gap-2 sm:grid-cols-2">
          {analysis.parties.map((p, i) => (
            <li key={i} className="rounded-xl border border-slate-200 p-3">
              <p className="font-semibold text-slate-800">{p.name}</p>
              {p.role && <p className="text-sm text-slate-500">{p.role}</p>}
            </li>
          ))}
        </ul>
      </Block>

      <Block icon={ListChecks} title="Duties & obligations" count={analysis.duties.length} testid="duties">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr><th className="pb-2 pr-3">Who</th><th className="pb-2 pr-3">Must do</th><th className="pb-2">When</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.duties.map((d, i) => (
                <tr key={i} className="align-top">
                  <td className="py-2 pr-3 font-medium text-slate-700">{d.who || '—'}</td>
                  <td className="py-2 pr-3 text-slate-600">{d.what}</td>
                  <td className="py-2 whitespace-nowrap text-slate-600">{d.deadline || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      <section className="rounded-2xl bg-slate-50 p-4 text-sm">
        <p className="mb-2 font-semibold text-slate-600">Cross-check: found in the text by rule-based scanner</p>
        <div className="flex flex-wrap gap-1.5">
          {ruleDates.map((d, i) => <mark key={`d${i}`} className="hl-date text-xs">{d}</mark>)}
          {ruleAmounts.map((a, i) => <mark key={`a${i}`} className="hl-amount text-xs">{a}</mark>)}
          {!ruleDates.length && !ruleAmounts.length && <span className="text-slate-400">none</span>}
        </div>
      </section>
    </div>
  );
}
