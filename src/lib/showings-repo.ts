import { getSupabaseAdmin } from './supabase';
import { getTorontoNow } from './toronto-time';
import { SavedShowing, SlotRating, TimeSlot } from './types';

export interface CreateShowingInput {
  city: string;
  property_address: string;
  showing_date: string;
  time_slot: TimeSlot;
  agent_name: string;
  booked_score: number;
  booked_rating: SlotRating;
  booked_summary: string;
  booked_precip_prob: number;
}

export async function listUpcomingShowings(): Promise<SavedShowing[]> {
  const db = getSupabaseAdmin();
  const todayToronto = getTorontoNow().date;

  const { data, error } = await db
    .from('saved_showings')
    .select('*')
    .gte('showing_date', todayToronto)
    .order('showing_date', { ascending: true })
    .order('time_slot', { ascending: true })
    .returns<SavedShowing[]>();

  if (error) {
    throw new Error(`Failed to list showings: ${error.message}`);
  }
  return data ?? [];
}

export async function createShowing(
  input: CreateShowingInput
): Promise<SavedShowing> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('saved_showings')
    .insert({
      city: input.city,
      property_address: input.property_address.replace(/\s+/g, ' ').trim(),
      showing_date: input.showing_date,
      time_slot: input.time_slot,
      agent_name: input.agent_name.replace(/\s+/g, ' ').trim(),
      booked_score: input.booked_score,
      booked_rating: input.booked_rating,
      booked_summary: input.booked_summary,
      booked_precip_prob: input.booked_precip_prob,
    })
    .select('*')
    .single<SavedShowing>();

  if (error) {
    throw new Error(`Failed to save showing: ${error.message}`);
  }
  return data;
}

export function normalizeText(val: string): string {
  return val.replace(/\s+/g, ' ').trim().toLowerCase();
}

export async function findConflictingShowing(params: {
  city: string;
  property_address: string;
  showing_date: string;
  time_slot: TimeSlot;
  agent_name: string;
  excludeId?: string;
}): Promise<string | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('saved_showings')
    .select('id, city, property_address, agent_name')
    .eq('showing_date', params.showing_date)
    .eq('time_slot', params.time_slot)
    .returns<
      Array<{
        id: string;
        city: string;
        property_address: string;
        agent_name: string;
      }>
    >();

  if (error) {
    throw new Error(`Failed to check conflicts: ${error.message}`);
  }

  const targetAddr = normalizeText(params.property_address);
  const targetAgent = normalizeText(params.agent_name);

  for (const row of data ?? []) {
    if (params.excludeId && row.id === params.excludeId) continue;
    if (
      row.city === params.city &&
      normalizeText(row.property_address) === targetAddr
    ) {
      return `This property already has a showing booked for ${params.showing_date} (${params.time_slot}).`;
    }
    if (normalizeText(row.agent_name) === targetAgent) {
      return `${params.agent_name.trim()} already has another showing booked at ${params.time_slot} on ${params.showing_date}.`;
    }
  }
  return null;
}

export async function findShowingById(id: string): Promise<SavedShowing | null> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('saved_showings')
    .select('*')
    .eq('id', id)
    .maybeSingle<SavedShowing>();

  if (error) {
    throw new Error(`Failed to fetch showing: ${error.message}`);
  }
  return data ?? null;
}

export async function updateShowing(
  id: string,
  patch: Partial<CreateShowingInput>
): Promise<SavedShowing> {
  const db = getSupabaseAdmin();
  const payload: Record<string, unknown> = { ...patch };
  if (typeof patch.property_address === 'string') {
    payload.property_address = patch.property_address.replace(/\s+/g, ' ').trim();
  }
  if (typeof patch.agent_name === 'string') {
    payload.agent_name = patch.agent_name.replace(/\s+/g, ' ').trim();
  }

  const { data, error } = await db
    .from('saved_showings')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single<SavedShowing>();

  if (error) {
    throw new Error(`Failed to update showing: ${error.message}`);
  }
  return data;
}

export async function deleteShowing(id: string): Promise<void> {
  const db = getSupabaseAdmin();
  const { error } = await db.from('saved_showings').delete().eq('id', id);
  if (error) {
    throw new Error(`Failed to delete showing: ${error.message}`);
  }
}
