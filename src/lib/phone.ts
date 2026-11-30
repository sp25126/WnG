import { AppError } from './errors';

const ALLOWED_PHONE_CHARS = /^[+\d\s().-]+$/;

/**
 * Normalizes messy Canadian / North American phone numbers to E.164 (+1XXXXXXXXXX).
 * Accepts formats like "(416) 555-0192", "1-647-555-0192", "+1 905.555.0192", "4165550192".
 */
export function normalizeCanadianPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || !ALLOWED_PHONE_CHARS.test(trimmed)) {
    throw new AppError(
      400,
      'INVALID_PHONE',
      'Phone number contains invalid characters. Expected a Canadian 10-digit number.'
    );
  }

  const digits = trimmed.replace(/\D/g, '');

  let tenDigits: string;
  if (digits.length === 10) {
    tenDigits = digits;
  } else if (digits.length === 11 && digits.startsWith('1')) {
    tenDigits = digits.slice(1);
  } else {
    throw new AppError(
      400,
      'INVALID_PHONE',
      'Phone number must be a valid 10-digit Canadian/NANP number (with optional +1 country code).'
    );
  }

  // NANP rule: area code (NPA) and exchange code (NXX) cannot start with 0 or 1.
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(tenDigits)) {
    throw new AppError(
      400,
      'INVALID_PHONE',
      'Phone number does not match a valid Canadian/NANP area code and exchange format.'
    );
  }

  // Reject trivial repeated-digit placeholders such as 2222222222 or 9999999999.
  if (/^(\d)\1{9}$/.test(tenDigits)) {
    throw new AppError(
      400,
      'INVALID_PHONE',
      'Phone number appears to be a placeholder repeated-digit value.'
    );
  }

  return `+1${tenDigits}`;
}
