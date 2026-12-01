import { z } from 'zod';
import { AppError } from './errors';
import { normalizeCanadianPhone } from './phone';
import {
  CreateLeadInput,
  LEAD_SOURCES,
  LEAD_STATUSES,
  ListLeadsQuery,
  UpdateLeadInput,
} from './types';

const uuidSchema = z.string().uuid();

function parseMessyBudget(val: unknown): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().toLowerCase().replace(/[$,\s]|cad/g, '');
    const match = /^(-?\d+(?:\.\d+)?)(k|m)?$/.exec(cleaned);
    if (!match) return Number.NaN;
    const base = Number(match[1]);
    const mult = match[2] === 'k' ? 1_000 : match[2] === 'm' ? 1_000_000 : 1;
    return Math.round(base * mult);
  }
  return Number.NaN;
}

const createLeadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(200, 'Name must be 200 characters or fewer'),
  phone: z.string().trim().min(1, 'Phone is required'),
  email: z
    .union([
      z.string().trim().email('Invalid email address').transform((v) => v.toLowerCase()),
      z.literal('').transform(() => null),
      z.null(),
    ])
    .optional(),
  source: z.enum(LEAD_SOURCES),
  budget: z.preprocess(
    parseMessyBudget,
    z
      .union([
        z.number().finite('Budget must be a valid number').nonnegative('Budget must be 0 or greater').int('Budget must be a whole CAD amount'),
        z.null(),
      ])
      .optional()
  ),
  looking_for: z
    .union([
      z.string().trim().max(500, 'looking_for must be 500 characters or fewer').transform((v) => (v === '' ? null : v)),
      z.null(),
    ])
    .optional(),
  notes: z
    .union([
      z.string().trim().max(2000, 'notes must be 2000 characters or fewer').transform((v) => (v === '' ? null : v)),
      z.null(),
    ])
    .optional(),
});

const patchLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    note: z
      .string()
      .trim()
      .min(1, 'Note cannot be empty')
      .max(2000, 'Note must be 2000 characters or fewer')
      .optional(),
  })
  .refine((data) => data.status !== undefined || data.note !== undefined, {
    message: 'At least one of status or note must be provided',
  });

const listQuerySchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  source: z.enum(LEAD_SOURCES).optional(),
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(100, 'limit cannot exceed 100')
    .default(20),
  cursor: z.string().trim().min(1).optional(),
});

const cursorPayloadSchema = z.object({
  created_at: z.string().datetime({ offset: true }),
  id: z.string().uuid(),
});

function formatZodIssues(err: z.ZodError) {
  return err.issues.map((issue) => ({
    path: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export function parseLeadId(id: string): string {
  const result = uuidSchema.safeParse(id);
  if (!result.success) {
    throw new AppError(400, 'INVALID_ID', 'Lead ID must be a valid UUID.');
  }
  return result.data;
}

export function parseCreateLead(body: unknown): CreateLeadInput {
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid lead payload.',
      formatZodIssues(parsed.error)
    );
  }

  const normalizedPhone = normalizeCanadianPhone(parsed.data.phone);

  return {
    name: parsed.data.name,
    phone: normalizedPhone,
    email: parsed.data.email ?? null,
    source: parsed.data.source,
    budget: parsed.data.budget ?? null,
    looking_for: parsed.data.looking_for ?? null,
    notes: parsed.data.notes ?? null,
  };
}

export function parsePatchLead(body: unknown): UpdateLeadInput {
  const parsed = patchLeadSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid update payload.',
      formatZodIssues(parsed.error)
    );
  }
  return parsed.data;
}

export function encodeCursor(createdAt: string, id: string): string {
  return Buffer.from(
    JSON.stringify({ created_at: createdAt, id }),
    'utf8'
  ).toString('base64url');
}

export function decodeCursor(raw: string): { created_at: string; id: string } {
  try {
    const json = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      throw new Error('Invalid cursor structure');
    }
    return parsed.data;
  } catch {
    throw new AppError(
      400,
      'INVALID_CURSOR',
      'Pagination cursor is malformed or invalid.'
    );
  }
}

export function parseListLeadsQuery(
  searchParams: URLSearchParams
): ListLeadsQuery {
  const raw = {
    status: searchParams.get('status') ?? undefined,
    source: searchParams.get('source') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    cursor: searchParams.get('cursor') ?? undefined,
  };

  const parsed = listQuerySchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid query parameters.',
      formatZodIssues(parsed.error)
    );
  }

  return {
    status: parsed.data.status,
    source: parsed.data.source,
    limit: parsed.data.limit,
    cursor: parsed.data.cursor ? decodeCursor(parsed.data.cursor) : undefined,
  };
}
