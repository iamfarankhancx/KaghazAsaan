// Server tests: run with `npm test -w server`. No real API key needed - fetch is mocked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { parseJsonLoose, normalizeAnalysis, configuredProviders } from '../src/ai.js';

function start(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

const sampleAnalysis = {
  title: 'Disconnection Notice',
  urgency: 'HIGH',
  summary_en: 'Pay your bill.',
  summary_ur: 'بل ادا کریں۔',
  dates: [{ label: 'Due date', date: '15-01-2027', iso: '2027-01-15', isDeadline: true }],
  amounts: [{ label: 'Arrears', amount: 'Rs. 18,450' }],
};

function geminiMock(payloadText, status = 200) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    return {
      ok: status < 400,
      status,
      text: async () =>
        status < 400 ? JSON.stringify({ candidates: [{ content: { parts: [{ text: payloadText }] } }] }) : '{"error":"x"}',
    };
  };
  return { fetchImpl, calls };
}

const DOC = 'NOTICE: Your electricity bill of Rs. 18,450 is unpaid. Pay before 15-01-2027 or supply will be disconnected.';

test('health reports no AI when no keys are set', async () => {
  const { server, url } = await start(createApp({ env: {} }));
  const r = await (await fetch(`${url}/api/health`)).json();
  assert.equal(r.ok, true);
  assert.equal(r.aiAvailable, false);
  server.close();
});

test('analyze rejects text that is too short (400)', async () => {
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'k' } }));
  const res = await fetch(`${url}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'hi' }) });
  assert.equal(res.status, 400);
  server.close();
});

test('analyze returns 503 NO_KEY without keys', async () => {
  const { server, url } = await start(createApp({ env: {} }));
  const res = await fetch(`${url}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC }) });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'NO_KEY');
  server.close();
});

test('analyze calls Gemini, normalises the JSON and caches the result', async () => {
  const { fetchImpl, calls } = geminiMock('```json\n' + JSON.stringify(sampleAnalysis) + '\n```');
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'test-key' }, fetchImpl }));
  const post = () => fetch(`${url}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC }) }).then((r) => r.json());
  const first = await post();
  assert.equal(first.provider, 'gemini');
  assert.equal(first.analysis.urgency, 'high');
  assert.equal(first.analysis.amounts[0].amount, 'Rs. 18,450');
  assert.deepEqual(first.analysis.parties, []);
  assert.equal(calls[0].opts.headers['x-goog-api-key'], 'test-key');
  assert.ok(!calls[0].url.includes('test-key'), 'key must not be in the URL');
  const second = await post();
  assert.equal(second.cached, true);
  assert.equal(calls.length, 1, 'second request served from cache');
  server.close();
});

test('rate limit (429) from Gemini falls back to Groq in auto mode', async () => {
  const calls = [];
  const fetchImpl = async (u) => {
    calls.push(u);
    if (u.includes('generativelanguage')) return { ok: false, status: 429, text: async () => '{}' };
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'The due date is 15-01-2027.' } }] }) };
  };
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a', GROQ_API_KEY: 'b' }, fetchImpl }));
  const r = await (await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC, question: 'When is the due date?' }) })).json();
  assert.equal(r.provider, 'groq');
  assert.match(r.answer, /15-01-2027/);
  assert.equal(calls.length, 2);
  server.close();
});

test('when Gemini and Groq both fail, the Gemini (main) error is reported', async () => {
  const fetchImpl = async (u) =>
    u.includes('generativelanguage')
      ? { ok: false, status: 404, text: async () => '{"error":{"message":"model is no longer available"}}' }
      : { ok: false, status: 401, text: async () => '{}' };
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a', GROQ_API_KEY: 'wrong' }, fetchImpl }));
  const res = await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC, question: 'Amount?' }) });
  const body = await res.json();
  assert.equal(body.code, 'BAD_MODEL');
  assert.match(body.error, /^Gemini model not found/);
  assert.match(body.error, /Backup also failed: Groq API key is invalid/);
  server.close();
});

test('Gemini "high demand" (503) is retried once', async () => {
  let n = 0;
  const fetchImpl = async () =>
    ++n === 1
      ? { ok: false, status: 503, text: async () => '{}' }
      : { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Rs. 18,450' }] } }] }) };
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a', AI_RETRY_MS: '0' }, fetchImpl }));
  const r = await (await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC, question: 'Amount?' }) })).json();
  assert.equal(r.answer, 'Rs. 18,450');
  assert.equal(n, 2);
  server.close();
});

test('rate limit with a single provider returns a friendly 429', async () => {
  const { fetchImpl } = geminiMock('', 429);
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a' }, fetchImpl }));
  const res = await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC, question: 'Amount?' }) });
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /Demo mode/);
  server.close();
});

test('chat rejects an empty question', async () => {
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a' } }));
  const res = await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC, question: '  ' }) });
  assert.equal(res.status, 400);
  server.close();
});

test('ocr rejects non-image input', async () => {
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a' } }));
  const res = await fetch(`${url}/api/ocr`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mimeType: 'application/pdf', data: 'AAAA' }) });
  assert.equal(res.status, 400);
  server.close();
});

test('parseJsonLoose handles fenced and noisy JSON', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('Here you go: {"a":2} thanks'), { a: 2 });
  assert.throws(() => parseJsonLoose('no json here'));
});

test('normalizeAnalysis fills missing fields and drops bad ISO dates', () => {
  const n = normalizeAnalysis({ dates: [{ date: 'next week', iso: 'soon' }] });
  assert.equal(n.urgency, 'medium');
  assert.equal(n.dates[0].iso, '');
  assert.deepEqual(n.actions_ur, []);
});

test('provider order respects AI_PROVIDER=groq', () => {
  assert.deepEqual(configuredProviders({ AI_PROVIDER: 'groq', GEMINI_API_KEY: 'a', GROQ_API_KEY: 'b' }), ['groq', 'gemini']);
  assert.deepEqual(configuredProviders({ GEMINI_API_KEY: 'a' }), ['gemini']);
});

test('normalizeAnalysis keeps valid key facts and drops empty ones', () => {
  const a = normalizeAnalysis({
    keyFacts: [
      { label_en: 'Roll number', label_ur: 'رول نمبر', value: '4410237' },
      { label: 'Due date', value: '12-01-2027' },
      { label_en: 'Empty', value: '' },
      'garbage',
    ],
  });
  assert.deepEqual(a.keyFacts, [
    { label_en: 'Roll number', label_ur: 'رول نمبر', value: '4410237' },
    { label_en: 'Due date', label_ur: '', value: '12-01-2027' },
  ]);
});

test('Urdu text with Hindi/Bengali letters is generated again once', async () => {
  let n = 0;
  const bad = { ...sampleAnalysis, summary_ur: 'یہ ساتویں सेमेस्टर کا فیس چالان ہے۔' };
  const good = { ...sampleAnalysis, summary_ur: 'یہ ساتویں سمسٹر کا فیس چالان ہے۔' };
  const fetchImpl = async () => ({
    ok: true, status: 200,
    text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(++n === 1 ? bad : good) }] } }] }),
  });
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a' }, fetchImpl }));
  const r = await (await fetch(`${url}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC }) })).json();
  assert.equal(n, 2);
  assert.equal(r.analysis.summary_ur, good.summary_ur);
  server.close();
});

test('if the model keeps using Hindi letters, those words are spelled with Urdu letters', async () => {
  let n = 0;
  const bad = { ...sampleAnalysis, summary_ur: 'یہ نیشنل टेस्टिंग بورڈ کی سلپ ہے۔' };
  const fetchImpl = async () => ({
    ok: true, status: 200,
    text: async () => { n++; return JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(bad) }] } }] }); },
  });
  const { server, url } = await start(createApp({ env: { GEMINI_API_KEY: 'a' }, fetchImpl }));
  const r = await (await fetch(`${url}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: DOC }) })).json();
  assert.equal(n, 2);
  assert.equal(r.analysis.summary_ur, 'یہ نیشنل ٹیسٹنگ بورڈ کی سلپ ہے۔');
  server.close();
});
