import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/errors';
import { assertValidTransition } from '@/lib/status';
import { LeadStatus } from '@/lib/types';

describe('assertValidTransition', () => {
  const validPairs: Array<[LeadStatus, LeadStatus]> = [
    ['new', 'new'],
    ['new', 'contacted'],
    ['new', 'qualified'],
    ['new', 'closed_lost'],
    ['contacted', 'qualified'],
    ['contacted', 'closed_lost'],
    ['qualified', 'closed_won'],
    ['qualified', 'closed_lost'],
    ['closed_lost', 'contacted'],
  ];

  it.each(validPairs)('allows transition from %s to %s', (from, to) => {
    expect(() => assertValidTransition(from, to)).not.toThrow();
  });

  const invalidPairs: Array<[LeadStatus, LeadStatus]> = [
    ['new', 'closed_won'],
    ['contacted', 'new'],
    ['contacted', 'closed_won'],
    ['qualified', 'new'],
    ['qualified', 'contacted'],
    ['closed_won', 'new'],
    ['closed_won', 'contacted'],
    ['closed_won', 'qualified'],
    ['closed_won', 'closed_lost'],
    ['closed_lost', 'new'],
    ['closed_lost', 'qualified'],
    ['closed_lost', 'closed_won'],
  ];

  it.each(invalidPairs)('rejects transition from %s to %s with 422', (from, to) => {
    try {
      assertValidTransition(from, to);
      expect.fail('Expected AppError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(422);
      expect((err as AppError).code).toBe('INVALID_STATUS_TRANSITION');
    }
  });
});
