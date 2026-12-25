import { useRef, useState } from 'react';
import { FileUp, ClipboardPaste, ScanText, Image, FileText } from 'lucide-react';
import { Button, Card, Segmented, Notice } from './ui.jsx';
import { ACCEPTED, MAX_FILE_MB } from '../lib/ocr.js';

export default function UploadPanel({ onFile, onText, settings, onSettings, visionAvailable, error }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [mode, setMode] = useState('file');
  const [pasted, setPasted] = useState('');

  const drop = (e) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onFile(f);
  };

  return (
    <Card className="p-5 sm:p-6" data-testid="upload-panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">1. Add your document</h2>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[{ value: 'file', label: 'Upload file' }, { value: 'paste', label: 'Paste text' }]}
        />
      </div>

      {mode === 'file' ? (
        <>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={drop}
            onClick={() => input.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
              drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-brand-500 hover:bg-slate-50'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
              <FileUp className="h-7 w-7" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Drop a PDF or photo here, or click to choose</p>
              <p className="urdu-inline text-sm text-slate-500">دستاویز کی پی ڈی ایف یا تصویر یہاں ڈالیں</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5"><FileText className="h-3 w-3" /> PDF (digital or scanned)</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5"><Image className="h-3 w-3" /> JPG / PNG / WEBP</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5">max {MAX_FILE_MB} MB</span>
            </div>
            <input
              ref={input}
              type="file"
              accept={ACCEPTED}
              className="hidden"
              data-testid="file-input"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
            />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500"><ScanText className="h-3.5 w-3.5" /> OCR language</p>
              <Segmented
                value={settings.ocrLang}
                onChange={(v) => onSettings({ ...settings, ocrLang: v })}
                options={[{ value: 'auto', label: 'Auto' }, { value: 'eng', label: 'English' }, { value: 'urd', label: 'اردو', urdu: true }, { value: 'both', label: 'Both' }]}
              />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">OCR engine (for scans/photos)</p>
              <Segmented
                value={settings.ocrEngine}
                onChange={(v) => onSettings({ ...settings, ocrEngine: v })}
                options={[
                  { value: 'auto', label: visionAvailable ? 'Auto (Gemini Vision)' : 'Auto' },
                  { value: 'tesseract', label: 'Tesseract (in browser)' },
                  ...(visionAvailable ? [{ value: 'gemini', label: 'Gemini Vision' }] : []),
                ]}
              />
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            data-testid="paste-input"
            rows={9}
            placeholder="Paste the text of the letter, notice or agreement here…"
            className="w-full resize-y rounded-xl border border-slate-300 p-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">{pasted.length.toLocaleString()} characters</span>
            <Button icon={ClipboardPaste} disabled={pasted.trim().length < 20} onClick={() => onText(pasted)} data-testid="paste-submit">
              Explain this text
            </Button>
          </div>
        </div>
      )}
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
    </Card>
  );
}
