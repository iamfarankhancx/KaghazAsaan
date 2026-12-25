import { describe, it, expect } from 'vitest';
import { toISODate, extractDates, extractAmounts, extractDuties, extractParties, daysUntil, highlightRanges, splitSentences } from '../extract.js';
import { offlineAnalysis, offlineAnswer, retrieve } from '../offline.js';
import { SAMPLES } from '../../data/samples.js';

const bill = SAMPLES.find((s) => s.id === 'bill').text;
const rent = SAMPLES.find((s) => s.id === 'rent').text;

describe('toISODate', () => {
  it('parses day-first numeric dates (Pakistan format)', () => {
    expect(toISODate('05-01-2027')).toBe('2027-01-05');
    expect(toISODate('5/1/27')).toBe('2027-01-05');
    expect(toISODate('2027-01-15')).toBe('2027-01-15');
  });
  it('parses written dates', () => {
    expect(toISODate('1st day of December, 2026')).toBe('2026-12-01');
    expect(toISODate('January 15, 2027')).toBe('2027-01-15');
    expect(toISODate('15 Jan 2027')).toBe('2027-01-15');
  });
  it('rejects impossible dates', () => {
    expect(toISODate('31-02-2027')).toBe('');
    expect(toISODate('next Monday')).toBe('');
  });
});

describe('extraction on sample electricity notice', () => {
  it('finds all dates and flags deadlines', () => {
    const d = extractDates(bill);
    const values = d.map((x) => x.value);
    expect(values).toContain('05-01-2027');
    expect(values).toContain('30-12-2026');
    expect(d.find((x) => x.value === '05-01-2027').isDeadline).toBe(true);
  });
  it('finds amounts with currency', () => {
    const a = extractAmounts(bill).map((x) => x.value);
    expect(a).toContain('Rs. 18,450/-');
    expect(a).toContain('Rs. 2,000/-');
  });
  it('finds duty sentences', () => {
    expect(extractDuties(bill).some((s) => /directed to clear/.test(s))).toBe(true);
  });
});

describe('parties', () => {
  it('finds people, organisations and CNIC numbers', () => {
    const p = extractParties(rent);
    expect(p.names.some((n) => n.includes('Khalid Mehmood'))).toBe(true);
    expect(p.names.some((n) => n.includes('Sana Iqbal'))).toBe(true);
    expect(p.cnics).toContain('37405-7654321-3');
  });
});

describe('helpers', () => {
  it('counts days until a deadline', () => {
    expect(daysUntil('2027-01-05', new Date(2026, 11, 25))).toBe(11);
    expect(daysUntil('2026-12-20', new Date(2026, 11, 25))).toBe(-5);
  });
  it('builds non-overlapping highlight ranges', () => {
    const r = highlightRanges('Pay Rs. 500/- on or before 05-01-2027.');
    expect(r.map((x) => x.type)).toEqual(['amount', 'duty', 'date']);
  });
  it('splits English and Urdu sentences', () => {
    expect(splitSentences('پہلا جملہ۔ دوسرا جملہ۔')).toHaveLength(2);
  });
});

describe('offline mode', () => {
  it('produces an analysis without AI', () => {
    const a = offlineAnalysis(bill);
    expect(a.offline).toBe(true);
    expect(a.urgency).toBe('high');
    expect(a.amounts.length).toBeGreaterThan(1);
  });
  it('answers Roman Urdu questions by retrieval', () => {
    expect(retrieve(rent, 'kiraya kitna hai?').join(' ')).toMatch(/45,000/);
    expect(offlineAnswer(bill, 'zzzz qqqq')).toMatch(/Offline mode/);
  });
});

describe('context sentences', () => {
  it('keeps "Rs." inside the sentence used as context', () => {
    const a = extractAmounts(bill).find((x) => x.value === 'Rs. 18,450/-');
    expect(a.context).toMatch(/^It is hereby notified/);
    expect(a.context).toMatch(/late payment surcharge of Rs\. 1,230\/-/);
  });
});
