import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/errors';
import { normalizeCanadianPhone } from '@/lib/phone';

describe('normalizeCanadianPhone', () => {
  it('normalizes common Canadian phone formats to E.164', () => {
    const expected = '+14165550192';
    const formats = [
      '4165550192',
      '416-555-0192',
      '(416) 555-0192',
      '416.555.0192',
      '14165550192',
      '1-416-555-0192',
      '+1 416 555 0192',
      '  +1 (416) 555-0192  ',
    ];

    for (const raw of formats) {
      expect(normalizeCanadianPhone(raw)).toBe(expected);
    }
  });

  it('rejects invalid lengths, non-NANP codes, placeholders, and letters', () => {
    const invalidInputs = [
      '',
      '12345',
      '416555019200',
      '+44 20 7946 0958',
      '016-555-0192', // area code starts with 0
      '116-555-0192', // area code starts with 1
      '416-055-0192', // exchange starts with 0
      '416-155-0192', // exchange starts with 1
      '222-222-2222', // repeated digits
      '416-ABC-0192', // letters
    ];

    for (const raw of invalidInputs) {
      expect(() => normalizeCanadianPhone(raw)).toThrowError(AppError);
    }
  });
});
