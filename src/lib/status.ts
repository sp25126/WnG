import { AppError } from './errors';
import { LeadStatus } from './types';

export const ALLOWED_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ['contacted', 'qualified', 'closed_lost'],
  contacted: ['qualified', 'closed_lost'],
  qualified: ['closed_won', 'closed_lost'],
  closed_lost: ['contacted'],
  closed_won: [],
};

/**
 * Validates whether a lead can move from `current` to `next`.
 * Same-status updates are treated as idempotent no-ops (e.g. when only adding a note).
 */
export function assertValidTransition(
  current: LeadStatus,
  next: LeadStatus
): void {
  if (current === next) {
    return;
  }

  const allowed = ALLOWED_TRANSITIONS[current];
  if (!allowed.includes(next)) {
    throw new AppError(
      422,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition lead status from '${current}' to '${next}'.`,
      {
        current_status: current,
        requested_status: next,
        allowed_transitions: allowed,
      }
    );
  }
}
