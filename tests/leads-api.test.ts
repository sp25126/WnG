import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '@/lib/errors';
import {
  createHealthHandler,
  createLeadByIdHandlers,
  createLeadsHandlers,
} from '@/lib/handlers';
import { LeadsRepository } from '@/lib/leads-repo';
import { assertValidTransition } from '@/lib/status';
import {
  CreateLeadInput,
  Lead,
  LeadNote,
  ListLeadsQuery,
  PaginatedLeadsResult,
  UpdateLeadInput,
} from '@/lib/types';
import { encodeCursor } from '@/lib/validation';

class InMemoryLeadsRepository implements LeadsRepository {
  private rows: Lead[] = [];
  private tick = 0;

  private nextIso(): string {
    this.tick += 1;
    return new Date(1764480000000 + this.tick * 1000).toISOString();
  }

  async createOrMerge(
    input: CreateLeadInput
  ): Promise<{ lead: Lead; duplicate: boolean }> {
    const existing = this.rows.find((r) => r.phone === input.phone);
    const now = this.nextIso();

    if (!existing) {
      const lead: Lead = {
        id: randomUUID(),
        name: input.name,
        phone: input.phone,
        email: input.email ?? null,
        source: input.source,
        budget: input.budget ?? null,
        looking_for: input.looking_for ?? null,
        status: 'new',
        notes: input.notes
          ? [{ text: input.notes, created_at: now, type: 'agent' }]
          : [],
        submission_count: 1,
        created_at: now,
        updated_at: now,
      };
      this.rows.push(lead);
      return { lead, duplicate: false };
    }

    const updatedNotes: LeadNote[] = [
      ...existing.notes,
      { text: `Resubmitted via ${input.source}`, created_at: now, type: 'system' },
      ...(input.notes
        ? [{ text: input.notes, created_at: now, type: 'agent' as const }]
        : []),
    ];

    existing.email = existing.email ?? input.email ?? null;
    existing.budget = existing.budget ?? input.budget ?? null;
    existing.looking_for = existing.looking_for ?? input.looking_for ?? null;
    existing.notes = updatedNotes;
    existing.submission_count += 1;
    existing.updated_at = now;

    return { lead: { ...existing }, duplicate: true };
  }

  async list(query: ListLeadsQuery): Promise<PaginatedLeadsResult> {
    let filtered = [...this.rows];

    if (query.status) {
      filtered = filtered.filter((r) => r.status === query.status);
    }
    if (query.source) {
      filtered = filtered.filter((r) => r.source === query.source);
    }

    filtered.sort((a, b) => {
      if (a.created_at !== b.created_at) {
        return b.created_at.localeCompare(a.created_at);
      }
      return b.id.localeCompare(a.id);
    });

    if (query.cursor) {
      const { created_at, id } = query.cursor;
      filtered = filtered.filter(
        (r) =>
          r.created_at < created_at ||
          (r.created_at === created_at && r.id < id)
      );
    }

    const hasMore = filtered.length > query.limit;
    const leads = hasMore ? filtered.slice(0, query.limit) : filtered;
    const last = leads[leads.length - 1];

    return {
      leads,
      has_more: hasMore,
      next_cursor: hasMore && last ? encodeCursor(last.created_at, last.id) : null,
    };
  }

  async findById(id: string): Promise<Lead | null> {
    return this.rows.find((r) => r.id === id) ?? null;
  }

  async updateById(id: string, input: UpdateLeadInput): Promise<Lead> {
    const existing = this.rows.find((r) => r.id === id);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Lead '${id}' was not found.`);
    }
    if (input.status !== undefined) {
      assertValidTransition(existing.status, input.status);
      existing.status = input.status;
    }
    const now = this.nextIso();
    if (input.note) {
      existing.notes = [
        ...existing.notes,
        { text: input.note, created_at: now, type: 'agent' },
      ];
    }
    existing.updated_at = now;
    return { ...existing };
  }

  async ping(): Promise<void> {
    return;
  }
}

const TEST_KEY = 'test-secret-key-123';

function makeRequest(
  url: string,
  options: { method?: string; body?: unknown; rawBody?: string; apiKey?: string | null } = {}
): Request {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (options.apiKey !== null) {
    headers.set('x-api-key', options.apiKey ?? TEST_KEY);
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
  };

  if (options.rawBody !== undefined) {
    init.body = options.rawBody;
  } else if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }

  return new Request(url, init);
}

describe('Leads API routes', () => {
  let repo: InMemoryLeadsRepository;
  let leadsHandlers: ReturnType<typeof createLeadsHandlers>;
  let leadByIdHandlers: ReturnType<typeof createLeadByIdHandlers>;
  let healthHandler: ReturnType<typeof createHealthHandler>;

  beforeEach(() => {
    process.env.API_KEY = TEST_KEY;
    repo = new InMemoryLeadsRepository();
    leadsHandlers = createLeadsHandlers(repo);
    leadByIdHandlers = createLeadByIdHandlers(repo);
    healthHandler = createHealthHandler(repo);
  });

  it('rejects requests missing or using an invalid x-api-key with 401', async () => {
    const missing = await leadsHandlers.GET(
      makeRequest('http://localhost/api/leads', { apiKey: null })
    );
    expect(missing.status).toBe(401);

    const wrong = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        apiKey: 'wrong-key',
        body: { name: 'Maya', phone: '4165550192', source: 'website' },
      })
    );
    expect(wrong.status).toBe(401);
  });

  it('creates a new lead (201) and merges duplicate submissions by normalized phone (200)', async () => {
    const createRes = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        body: {
          name: 'Maya Patel',
          phone: '(416) 555-0192',
          email: 'MAYA@EXAMPLE.COM',
          source: 'website',
          looking_for: '3-bed detached in Brampton',
        },
      })
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.data.phone).toBe('+14165550192');
    expect(createdJson.data.email).toBe('maya@example.com');
    expect(createdJson.data.status).toBe('new');
    expect(createdJson.meta.duplicate).toBe(false);
    expect(createdJson.meta.submission_count).toBe(1);

    // Same person submits again via Instagram with different phone formatting
    const dupRes = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        body: {
          name: 'Maya P.',
          phone: '1-416-555-0192',
          source: 'instagram',
          budget: 950000,
        },
      })
    );
    expect(dupRes.status).toBe(200);
    const dupJson = await dupRes.json();
    expect(dupJson.data.id).toBe(createdJson.data.id);
    expect(dupJson.data.budget).toBe(950000);
    expect(dupJson.data.email).toBe('maya@example.com');
    expect(dupJson.meta.duplicate).toBe(true);
    expect(dupJson.meta.submission_count).toBe(2);
    expect(dupJson.data.notes[0].text).toContain('Resubmitted via instagram');
  });

  it('returns 400 for malformed JSON, invalid email, invalid source, or negative budget', async () => {
    const badJson = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        rawBody: '{bad json',
      })
    );
    expect(badJson.status).toBe(400);

    const badFields = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        body: {
          name: 'Alex',
          phone: '4165550199',
          email: 'not-an-email',
          source: 'tiktok',
          budget: -500,
        },
      })
    );
    expect(badFields.status).toBe(400);
    const errJson = await badFields.json();
    expect(errJson.error.code).toBe('VALIDATION_ERROR');
  });

  it('supports GET /api/leads/:id, 400 on invalid UUID, and 404 when missing', async () => {
    const invalidId = await leadByIdHandlers.GET(
      makeRequest('http://localhost/api/leads/not-a-uuid'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    );
    expect(invalidId.status).toBe(400);

    const missingId = await leadByIdHandlers.GET(
      makeRequest(`http://localhost/api/leads/${randomUUID()}`),
      { params: Promise.resolve({ id: randomUUID() }) }
    );
    expect(missingId.status).toBe(404);
  });

  it('validates status transitions (422) and appends agent notes on PATCH', async () => {
    const res = await leadsHandlers.POST(
      makeRequest('http://localhost/api/leads', {
        method: 'POST',
        body: { name: 'Liam Chen', phone: '647-555-0144', source: 'referral' },
      })
    );
    const { data: lead } = await res.json();

    // Invalid jump: new -> closed_won
    const invalidPatch = await leadByIdHandlers.PATCH(
      makeRequest(`http://localhost/api/leads/${lead.id}`, {
        method: 'PATCH',
        body: { status: 'closed_won' },
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(invalidPatch.status).toBe(422);

    // Valid transition + note
    const validPatch = await leadByIdHandlers.PATCH(
      makeRequest(`http://localhost/api/leads/${lead.id}`, {
        method: 'PATCH',
        body: { status: 'contacted', note: 'Called and booked viewing for Saturday' },
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(validPatch.status).toBe(200);
    const patched = await validPatch.json();
    expect(patched.data.status).toBe('contacted');
    expect(patched.data.notes).toHaveLength(1);
    expect(patched.data.notes[0].text).toBe(
      'Called and booked viewing for Saturday'
    );
  });

  it('filters by status & source and paginates with cursor', async () => {
    const phones = ['4165550101', '4165550102', '4165550103', '4165550104'];
    for (let i = 0; i < phones.length; i += 1) {
      await leadsHandlers.POST(
        makeRequest('http://localhost/api/leads', {
          method: 'POST',
          body: {
            name: `Lead ${i + 1}`,
            phone: phones[i],
            source: i === 3 ? 'facebook' : 'website',
          },
        })
      );
    }

    // Page 1: website leads, limit 2
    const page1Res = await leadsHandlers.GET(
      makeRequest('http://localhost/api/leads?source=website&status=new&limit=2')
    );
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.data).toHaveLength(2);
    expect(page1.pagination.has_more).toBe(true);
    expect(page1.pagination.next_cursor).toBeTruthy();

    // Page 2 using next_cursor
    const page2Res = await leadsHandlers.GET(
      makeRequest(
        `http://localhost/api/leads?source=website&status=new&limit=2&cursor=${page1.pagination.next_cursor}`
      )
    );
    expect(page2Res.status).toBe(200);
    const page2 = await page2Res.json();
    expect(page2.data).toHaveLength(1);
    expect(page2.pagination.has_more).toBe(false);
    expect(page2.pagination.next_cursor).toBeNull();
  });

  it('returns 200 on GET /api/health', async () => {
    const res = await healthHandler.GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.db).toBe('connected');
  });

  it('parses messy budget strings ($950k, $1.2M) and honors Idempotency-Key on retries', async () => {
    const headers = {
      'content-type': 'application/json',
      'x-api-key': TEST_KEY,
      'idempotency-key': 'webhook-evt-001',
    };

    const req1 = new Request('http://localhost/api/leads', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Noah Singh',
        phone: '905-555-0199',
        source: 'facebook',
        budget: '$950k',
      }),
    });
    const res1 = await leadsHandlers.POST(req1);
    expect(res1.status).toBe(201);
    const json1 = await res1.json();
    expect(json1.data.budget).toBe(950000);
    expect(json1.meta.submission_count).toBe(1);

    // Retry with same Idempotency-Key should not increment submission_count
    const req2 = new Request('http://localhost/api/leads', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Noah Singh',
        phone: '905-555-0199',
        source: 'facebook',
        budget: '$950k',
      }),
    });
    const res2 = await leadsHandlers.POST(req2);
    expect(res2.status).toBe(201);
    const json2 = await res2.json();
    expect(json2.meta.submission_count).toBe(1);
  });
});
