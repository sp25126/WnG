import { NextResponse } from 'next/server';
import { requireApiKey } from './auth';
import { AppError, errorResponse } from './errors';
import { LeadsRepository } from './leads-repo';
import {
  parseCreateLead,
  parseLeadId,
  parseListLeadsQuery,
  parsePatchLead,
} from './validation';

async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Request body must be valid JSON.'
    );
  }
}

export function createLeadsHandlers(repo: LeadsRepository) {
  async function POST(request: Request): Promise<NextResponse> {
    try {
      requireApiKey(request);
      const body = await parseJsonBody(request);
      const input = parseCreateLead(body);
      const { lead, duplicate } = await repo.createOrMerge(input);

      return NextResponse.json(
        {
          data: lead,
          meta: {
            duplicate,
            submission_count: lead.submission_count,
          },
        },
        { status: duplicate ? 200 : 201 }
      );
    } catch (err) {
      return errorResponse(err);
    }
  }

  async function GET(request: Request): Promise<NextResponse> {
    try {
      requireApiKey(request);
      const { searchParams } = new URL(request.url);
      const query = parseListLeadsQuery(searchParams);
      const result = await repo.list(query);

      return NextResponse.json(
        {
          data: result.leads,
          pagination: {
            limit: query.limit,
            next_cursor: result.next_cursor,
            has_more: result.has_more,
          },
        },
        { status: 200 }
      );
    } catch (err) {
      return errorResponse(err);
    }
  }

  return { POST, GET };
}

export function createLeadByIdHandlers(repo: LeadsRepository) {
  async function GET(
    request: Request,
    context: { params: Promise<{ id: string }> }
  ): Promise<NextResponse> {
    try {
      requireApiKey(request);
      const { id: rawId } = await context.params;
      const id = parseLeadId(rawId);
      const lead = await repo.findById(id);

      if (!lead) {
        throw new AppError(404, 'NOT_FOUND', `Lead '${id}' was not found.`);
      }

      return NextResponse.json({ data: lead }, { status: 200 });
    } catch (err) {
      return errorResponse(err);
    }
  }

  async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> }
  ): Promise<NextResponse> {
    try {
      requireApiKey(request);
      const { id: rawId } = await context.params;
      const id = parseLeadId(rawId);
      const body = await parseJsonBody(request);
      const input = parsePatchLead(body);
      const updated = await repo.updateById(id, input);

      return NextResponse.json({ data: updated }, { status: 200 });
    } catch (err) {
      return errorResponse(err);
    }
  }

  return { GET, PATCH };
}

export function createHealthHandler(repo: LeadsRepository) {
  async function GET(): Promise<NextResponse> {
    try {
      await repo.ping();
      return NextResponse.json(
        {
          status: 'ok',
          db: 'connected',
          timestamp: new Date().toISOString(),
        },
        { status: 200 }
      );
    } catch (err) {
      return errorResponse(err);
    }
  }

  return { GET };
}
