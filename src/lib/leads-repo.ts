import { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from './errors';
import { assertValidTransition } from './status';
import { getSupabaseAdmin } from './supabase';
import {
  CreateLeadInput,
  Lead,
  LeadNote,
  ListLeadsQuery,
  PaginatedLeadsResult,
  UpdateLeadInput,
} from './types';
import { encodeCursor } from './validation';

export interface LeadsRepository {
  createOrMerge(
    input: CreateLeadInput
  ): Promise<{ lead: Lead; duplicate: boolean }>;
  list(query: ListLeadsQuery): Promise<PaginatedLeadsResult>;
  findById(id: string): Promise<Lead | null>;
  updateById(id: string, input: UpdateLeadInput): Promise<Lead>;
  ping(): Promise<void>;
}

export class SupabaseLeadsRepository implements LeadsRepository {
  private readonly getClient: () => SupabaseClient;

  constructor(getClient: () => SupabaseClient = getSupabaseAdmin) {
    this.getClient = getClient;
  }

  async createOrMerge(
    input: CreateLeadInput
  ): Promise<{ lead: Lead; duplicate: boolean }> {
    const db = this.getClient();
    let { data: existing, error: lookupError } = await db
      .from('leads')
      .select('*')
      .eq('phone', input.phone)
      .maybeSingle<Lead>();

    if (lookupError) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to query leads.', {
        db_error: lookupError.message,
      });
    }

    let matchedBy: 'phone' | 'email' = 'phone';
    if (!existing && input.email) {
      const emailRes = await db
        .from('leads')
        .select('*')
        .eq('email', input.email)
        .maybeSingle<Lead>();
      if (emailRes.error) {
        throw new AppError(500, 'INTERNAL_ERROR', 'Failed to query leads by email.', {
          db_error: emailRes.error.message,
        });
      }
      if (emailRes.data) {
        existing = emailRes.data;
        matchedBy = 'email';
      }
    }

    const now = new Date().toISOString();

    if (!existing) {
      const initialNotes: LeadNote[] = input.notes
        ? [{ text: input.notes, created_at: now, type: 'agent' }]
        : [];

      const { data: created, error: insertError } = await db
        .from('leads')
        .insert({
          name: input.name,
          phone: input.phone,
          email: input.email ?? null,
          source: input.source,
          budget: input.budget ?? null,
          looking_for: input.looking_for ?? null,
          status: 'new',
          notes: initialNotes,
          submission_count: 1,
        })
        .select('*')
        .single<Lead>();

      if (insertError) {
        // Handle concurrent duplicate insert race condition gracefully
        if (insertError.code === '23505') {
          return this.createOrMerge(input);
        }
        throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create lead.', {
          db_error: insertError.message,
        });
      }

      return { lead: created, duplicate: false };
    }

    const updatedNotes: LeadNote[] = [
      ...(Array.isArray(existing.notes) ? existing.notes : []),
      {
        text:
          matchedBy === 'email'
            ? `Resubmitted via ${input.source} (matched by email)`
            : `Resubmitted via ${input.source}`,
        created_at: now,
        type: 'system',
      },
      ...(input.notes
        ? [{ text: input.notes, created_at: now, type: 'agent' as const }]
        : []),
    ];

    const { data: updated, error: updateError } = await db
      .from('leads')
      .update({
        email: existing.email ?? input.email ?? null,
        budget: existing.budget ?? input.budget ?? null,
        looking_for: existing.looking_for ?? input.looking_for ?? null,
        notes: updatedNotes,
        submission_count: existing.submission_count + 1,
      })
      .eq('id', existing.id)
      .select('*')
      .single<Lead>();

    if (updateError) {
      throw new AppError(
        500,
        'INTERNAL_ERROR',
        'Failed to merge duplicate lead.',
        { db_error: updateError.message }
      );
    }

    return { lead: updated, duplicate: true };
  }

  async list(query: ListLeadsQuery): Promise<PaginatedLeadsResult> {
    const db = this.getClient();
    let req = db
      .from('leads')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(query.limit + 1);

    if (query.status) {
      req = req.eq('status', query.status);
    }
    if (query.source) {
      req = req.eq('source', query.source);
    }
    if (query.cursor) {
      const { created_at, id } = query.cursor;
      req = req.or(
        `created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`
      );
    }

    const { data, error } = await req.returns<Lead[]>();

    if (error) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to list leads.', {
        db_error: error.message,
      });
    }

    const rows = data ?? [];
    const hasMore = rows.length > query.limit;
    const leads = hasMore ? rows.slice(0, query.limit) : rows;
    const last = leads[leads.length - 1];

    return {
      leads,
      has_more: hasMore,
      next_cursor: hasMore && last ? encodeCursor(last.created_at, last.id) : null,
    };
  }

  async findById(id: string): Promise<Lead | null> {
    const db = this.getClient();
    const { data, error } = await db
      .from('leads')
      .select('*')
      .eq('id', id)
      .maybeSingle<Lead>();

    if (error) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch lead.', {
        db_error: error.message,
      });
    }

    return data ?? null;
  }

  async updateById(id: string, input: UpdateLeadInput): Promise<Lead> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Lead '${id}' was not found.`);
    }

    if (input.status !== undefined) {
      assertValidTransition(existing.status, input.status);
    }

    const now = new Date().toISOString();
    const updatedNotes: LeadNote[] = [
      ...(Array.isArray(existing.notes) ? existing.notes : []),
      ...(input.note
        ? [{ text: input.note, created_at: now, type: 'agent' as const }]
        : []),
    ];

    const db = this.getClient();
    const { data, error } = await db
      .from('leads')
      .update({
        status: input.status ?? existing.status,
        notes: updatedNotes,
      })
      .eq('id', id)
      .select('*')
      .single<Lead>();

    if (error) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to update lead.', {
        db_error: error.message,
      });
    }

    return data;
  }

  async ping(): Promise<void> {
    const db = this.getClient();
    const { error } = await db.from('leads').select('id').limit(1);
    if (error) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Database health check failed.', {
        db_error: error.message,
      });
    }
  }
}

export const defaultLeadsRepository = new SupabaseLeadsRepository();
