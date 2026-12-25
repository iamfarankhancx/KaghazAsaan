import { describe, it, expect } from 'vitest';
import { findKeyFacts, guessType, offlineAnalysis, offlineAnswer } from '../offline.js';

const slip = `NATIONAL TESTING BOARD
ROLL NUMBER SLIP
Candidate Name: Ali Raza
Roll No: 4410237
Post Applied For: Junior Clerk (BPS-11)
Test Date: 17-01-2027 (Sunday)
Reporting Time: 08:30 AM
Test Time: 09:30 AM to 11:00 AM
Test Centre: Govt. Boys High School No. 2, Mall Road, Rawalpindi
Bring your original CNIC and this slip. Mobile phones are not allowed.`;

const gas = `NORTHERN GAS COMPANY LIMITED
Gas Bill
Consumer No: 18-4471-0093
Bill Month: DEC-2026
Due Date: 12-01-2027
Payable Within Due Date: Rs. 4,860
Late Payment Surcharge: Rs. 486
Payable After Due Date: Rs. 5,346`;

const fact = (facts, label) => facts.find((f) => f.label_en === label)?.value;

describe('offline key facts', () => {
  it('reads a roll number slip', () => {
    const f = findKeyFacts(slip);
    expect(fact(f, 'Roll number')).toBe('4410237');
    expect(fact(f, 'Test date')).toBe('17-01-2027');
    expect(fact(f, 'Reporting time')).toBe('08:30 AM');
    expect(fact(f, 'Test time')).toBe('09:30 AM to 11:00 AM');
    expect(fact(f, 'Test centre')).toMatch(/Mall Road, Rawalpindi/);
    expect(guessType(slip).en).toMatch(/roll number slip/);
  });
  it('reads a gas bill without mixing up the two amounts', () => {
    const f = findKeyFacts(gas);
    expect(fact(f, 'Due date')).toBe('12-01-2027');
    expect(fact(f, 'Amount to pay')).toBe('Rs. 4,860');
    expect(fact(f, 'Amount after due date')).toBe('Rs. 5,346');
    expect(fact(f, 'Late payment fine')).toBe('Rs. 486');
    expect(guessType(gas).en).toBe('gas bill');
  });
  it('writes a short bilingual summary instead of copying the raw text', () => {
    const a = offlineAnalysis(slip);
    expect(a.summary_en).toMatch(/^Offline reading/);
    expect(a.summary_en).toMatch(/Roll number: 4410237/);
    expect(a.summary_en).not.toMatch(/Mobile phones are not allowed/);
    expect(a.summary_ur).toMatch(/رول نمبر: 4410237/);
  });
  it('handles OCR quirks: two table cells on one line, and header row + value row', () => {
    const ocr = 'Candidate Name: Ali Raza Father Name: Muhammad Aslam\nPost Applied For: Junior Clerk (BPS-11)\n' +
      'Consumer No Bill Month Issue Date Due Date\n18-4471-0093 DEC-2026 28-12-2026 12-01-2027';
    const f = findKeyFacts(ocr);
    expect(fact(f, 'Name')).toBe('Ali Raza');
    expect(fact(f, 'Post / exam')).toBe('Junior Clerk (BPS-11)');
    expect(fact(f, 'Due date')).toBe('12-01-2027');
  });
  it('answers "kab aur kahan" from the key facts when there is no AI', () => {
    const a = offlineAnswer(slip, 'Mera test kab aur kahan hai?');
    expect(a).toMatch(/Test date: 17-01-2027/);
    expect(a).toMatch(/Test centre: Govt\. Boys High School/);
    expect(offlineAnswer(gas, 'Kitne paise dene hain?')).toMatch(/Amount to pay: Rs\. 4,860/);
  });
  it('keeps "AM" in a time range, reads the bill month, and picks the due date as the key date', () => {
    const f = findKeyFacts('Test Time: 09:30 AM to 11:00 AM Paper: MCQs (100 marks)\nBill Month Issue Date Due Date\nDecember 2026 28-12-2026 12-01-2027');
    expect(fact(f, 'Test time')).toBe('09:30 AM to 11:00 AM');
    expect(fact(f, 'Bill month')).toBe('December 2026');
    const e = findKeyFacts('Reference No Billing Month Reading Date Due Date\n07 11234 5678900 U DEC 26 22-12-2026 15-01-2027');
    expect(fact(e, 'Reference / consumer no.')).toBe('07 11234 5678900 U');
    expect(fact(e, 'Bill month')).toBe('DEC 26');
    expect(offlineAnalysis(gas).summary_en).toMatch(/most important date seems to be 12-01-2027/);
  });
  it('understands an Urdu notice without AI (type, deadline with "تک", fine)', () => {
    const ur = 'میونسپل کمیٹی واہ کینٹ\nنوٹس برائے خاتمہ تجاوزات\nتاریخ: 2026-12-20\nآپ کو ہدایت کی جاتی ہے کہ 7 دن کے اندر یعنی 2026-12-27 تک تمام سامان ہٹا لیں۔ بصورت دیگر آپ پر 5,000 روپے جرمانہ عائد کیا جائے گا۔';
    const a = offlineAnalysis(ur);
    expect(a.documentType).toMatch(/^Notice/);
    expect(fact(a.keyFacts, 'Due date')).toBe('2026-12-27');
    expect(fact(a.keyFacts, 'Fine')).toBe('Rs. 5,000');
    expect(a.summary_ur).toMatch(/نوٹس/);
  });
});
