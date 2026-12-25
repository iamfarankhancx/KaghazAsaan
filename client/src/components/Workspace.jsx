import { useState } from 'react';
import { ArrowLeft, Sparkles, Landmark, MessageCircle, FileDown, Info, TriangleAlert } from 'lucide-react';
import { Card, Tabs, Badge, Button, Notice } from './ui.jsx';
import DocumentView from './DocumentView.jsx';
import SummaryTab from './SummaryTab.jsx';
import KeyInfoTab from './KeyInfoTab.jsx';
import ChatTab from './ChatTab.jsx';
import ExportTab from './ExportTab.jsx';

const SOURCE = {
  gemini: 'Google Gemini', groq: 'Groq (Llama)', demo: 'Demo mode (saved output)', offline: 'Offline rule-based', cache: 'Saved result (cache)',
};

export default function Workspace({ doc, onBack, onReanalyze, onAsk, onClearChat, busy, chatBusy, sample }) {
  const [tab, setTab] = useState('summary');
  const a = doc.analysis;
  const terms = a.parties.map((p) => p.name).filter((n) => n.length < 60);
  const tabs = [
    { id: 'summary', label: 'Summary', icon: Sparkles },
    { id: 'info', label: 'Key info', icon: Landmark, count: a.dates.length + a.amounts.length },
    { id: 'chat', label: 'Ask', icon: MessageCircle, count: doc.chat.filter((m) => m.role === 'user').length || null },
    { id: 'export', label: 'Export', icon: FileDown },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-5">
      <div className="mb-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <Button variant="secondary" icon={ArrowLeft} onClick={onBack} data-testid="back">New document</Button>
        <div className="w-full min-w-0 sm:flex-1">
          <h1 className="text-xl font-extrabold text-slate-900 sm:truncate" data-testid="doc-title">{a.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge tone="info">{a.documentType}</Badge>
            <Badge tone={a.urgency}>{a.urgency} urgency</Badge>
            <span>Source: {SOURCE[doc.source] || doc.source}</span>
          </div>
        </div>
      </div>
      {doc.notice && <Notice tone="warn" icon={TriangleAlert} className="mb-4">{doc.notice}</Notice>}
      {doc.truncated && <Notice tone="info" icon={Info} className="mb-4">Long document: only the first part was sent to the AI.</Notice>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="order-2 min-w-0 lg:order-1">
          <DocumentView key={doc.id + doc.text.length} doc={doc} terms={terms} onReanalyze={onReanalyze} busy={busy} />
        </div>
        <Card className="order-1 min-w-0 p-4 lg:order-2">
          <Tabs tabs={tabs} active={tab} onChange={setTab} className="mb-4" />
          <div className={tab === 'summary' ? '' : 'hidden'}><SummaryTab analysis={a} /></div>
          {tab === 'info' && <KeyInfoTab analysis={a} text={doc.text} title={a.title} />}
          {tab === 'chat' && <ChatTab messages={doc.chat} onAsk={onAsk} onClear={onClearChat} busy={chatBusy} sample={sample} />}
          {tab === 'export' && <ExportTab doc={doc} analysis={a} messages={doc.chat} />}
        </Card>
      </div>
    </div>
  );
}
