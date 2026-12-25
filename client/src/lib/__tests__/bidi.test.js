import { describe, it, expect } from 'vitest';
import { fixUrduNumbers } from '../../components/Bidi.jsx';

describe('fixUrduNumbers (Urdu date direction fix)', () => {
  it('adds a Left-to-Right Mark before dates inside Urdu text', () => {
    expect(fixUrduNumbers('آخری تاریخ 05-01-2027 ہے')).toBe('آخری تاریخ \u200E05-01-2027 ہے');
  });
  it('leaves English text unchanged', () => {
    expect(fixUrduNumbers('Pay by 05-01-2027')).toBe('Pay by 05-01-2027');
  });
});
