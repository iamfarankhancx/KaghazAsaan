import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { generate, parseJsonLoose, normalizeAnalysis, hasForeignScript, foreignWords, fixForeignScript, toUrduScript, configuredProviders, AIError } from './ai.js';
import { ANALYZE_SYSTEM, buildAnalyzePrompt, chatSystem, OCR_PROMPT } from './prompts.js';

export const MAX_TEXT = 30000; // characters sent to the AI (free tiers have token limits)

export function createApp({ env = process.env, fetchImpl = fetch } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '12mb' }));

  // Small in-memory cache so the same document is not sent twice (saves free quota).
  const cache = new Map();
  const ai = (req) => generate(req, { env, fetchImpl });

  app.get('/api/health', (_req, res) => {
    const providers = configuredProviders(env);
    res.json({
      ok: true,
      aiAvailable: providers.length > 0,
      providers,
      vision: providers.includes('gemini'),
      models: { gemini: env.GEMINI_MODEL || 'gemini-3.5-flash-lite', groq: env.GROQ_MODEL || 'llama-3.3-70b-versatile' },
    });
  });

  app.post('/api/analyze', async (req, res, next) => {
    try {
      const text = String(req.body?.text || '').trim();
      if (text.length < 20) throw new AIError('Document text is too short to analyse (min 20 characters).', 400, 'BAD_INPUT');
      const clipped = text.slice(0, MAX_TEXT);
      const key = crypto.createHash('sha256').update(clipped).digest('hex');
      if (cache.has(key)) return res.json({ ...cache.get(key), cached: true });

      const request = { system: ANALYZE_SYSTEM, messages: [{ role: 'user', content: buildAnalyzePrompt(clipped) }], json: true };
      let out = await ai(request);
      let analysis = normalizeAnalysis(parseJsonLoose(out.text));
      if (hasForeignScript(analysis)) {
        // one more try that names the wrong words; keep the first answer if this fails or is not better
        try {
          const again = await ai({
            ...request,
            messages: [
              ...request.messages,
              { role: 'assistant', content: out.text },
              { role: 'user', content: `Your Urdu text contains Hindi/Bengali letters in these words: ${foreignWords(analysis).join(' ')}. Write every Urdu field again using ONLY Urdu (Arabic-script) letters, e.g. "گورنمنٹ", "سمسٹر". Return the complete JSON again.` },
            ],
          });
          const a2 = normalizeAnalysis(parseJsonLoose(again.text));
          if (!hasForeignScript(a2)) { out = again; analysis = a2; }
        } catch { /* keep the first answer */ }
        // still some Hindi/Bengali letters: spell those words with Urdu letters
        if (hasForeignScript(analysis)) analysis = fixForeignScript(analysis);
      }
      const result = {
        analysis,
        provider: out.provider,
        model: out.model,
        truncated: text.length > MAX_TEXT,
      };
      cache.set(key, result);
      res.json(result);
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/chat', async (req, res, next) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, MAX_TEXT);
      const question = String(req.body?.question || '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
      if (!text) throw new AIError('No document loaded.', 400, 'BAD_INPUT');
      if (!question) throw new AIError('Please type a question.', 400, 'BAD_INPUT');
      if (question.length > 1000) throw new AIError('Question is too long (max 1000 characters).', 400, 'BAD_INPUT');

      const messages = [
        ...history
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
          .map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) })),
        { role: 'user', content: question },
      ];
      const out = await ai({ system: chatSystem(text), messages });
      res.json({ answer: toUrduScript(out.text.trim()), provider: out.provider, model: out.model });
    } catch (e) {
      next(e);
    }
  });

  // Optional: AI OCR with Gemini Vision (better for Urdu / poor-quality scans).
  app.post('/api/ocr', async (req, res, next) => {
    try {
      const { mimeType, data } = req.body || {};
      if (!/^image\/(png|jpe?g|webp)$/.test(String(mimeType)) || !data) {
        throw new AIError('Send a PNG, JPG or WEBP image as base64.', 400, 'BAD_INPUT');
      }
      const out = await ai({
        messages: [{ role: 'user', content: OCR_PROMPT }],
        images: [{ mimeType, data: String(data).replace(/^data:[^,]+,/, '') }],
      });
      res.json({ text: out.text.trim(), provider: out.provider });
    } catch (e) {
      next(e);
    }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    const message = err.type === 'entity.too.large' ? 'File is too large.' : err.message || 'Server error';
    if (status >= 500) console.error('[error]', message);
    res.status(status).json({ error: message, code: err.code || 'SERVER_ERROR' });
  });

  return app;
}
