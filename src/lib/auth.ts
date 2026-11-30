import { createHash, timingSafeEqual } from 'node:crypto';
import { AppError } from './errors';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Validates the x-api-key header using constant-time comparison on SHA-256 digests
 * so key length differences cannot leak timing information.
 */
export function requireApiKey(request: Request): void {
  const expectedKey = process.env.API_KEY;
  if (!expectedKey) {
    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Server authentication is not configured.'
    );
  }

  const providedKey = request.headers.get('x-api-key');
  if (!providedKey) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing x-api-key header.');
  }

  const isValid = timingSafeEqual(sha256(providedKey), sha256(expectedKey));
  if (!isValid) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid API key.');
  }
}
