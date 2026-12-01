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

export async function deleteShowing(id: string): Promise<void> {
  const db = getSupabaseAdmin();
  const { error } = await db.from('saved_showings').delete().eq('id', id);
  if (error) {
    throw new Error(`Failed to delete showing: ${error.message}`);
  }
}
