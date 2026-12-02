import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildWeekRecommendations } from '@/lib/recommendation';
import {
  deleteShowing,
  findConflictingShowing,
  findShowingById,
  updateShowing,
} from '@/lib/showings-repo';
import { isSlotInPast } from '@/lib/toronto-time';
import { TIME_SLOTS } from '@/lib/types';
import { getWeatherForCity } from '@/lib/weather-service';

const uuidSchema = z.string().uuid();

const patchShowingSchema = z
  .object({
    showing_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
      .optional(),
    time_slot: z.enum(TIME_SLOTS).optional(),
    property_address: z.string().trim().min(3).max(200).optional(),
    agent_name: z.string().trim().min(1).max(100).optional(),
  })
  .refine(
    (d) =>
      d.showing_date !== undefined ||
      d.time_slot !== undefined ||
      d.property_address !== undefined ||
      d.agent_name !== undefined,
    { message: 'Provide at least one field to update.' }
  );

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Invalid showing ID.' }, { status: 400 });
    }

    const existing = await findShowingById(idCheck.data);
    if (!existing) {
      return NextResponse.json({ error: 'Showing not found.' }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = patchShowingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
        { status: 400 }
      );
    }

    const nextDate = parsed.data.showing_date ?? existing.showing_date;
    const nextSlot = parsed.data.time_slot ?? existing.time_slot;
    const nextAddress = parsed.data.property_address ?? existing.property_address;
    const nextAgent = parsed.data.agent_name ?? existing.agent_name;

    if (isSlotInPast(nextDate, nextSlot)) {
      return NextResponse.json(
        { error: 'Cannot reschedule to a slot that has already passed in Toronto time.' },
        { status: 400 }
      );
    }

    const conflict = await findConflictingShowing({
      city: existing.city,
      property_address: nextAddress,
      showing_date: nextDate,
      time_slot: nextSlot,
      agent_name: nextAgent,
      excludeId: existing.id,
    });
    if (conflict) {
      return NextResponse.json({ error: conflict }, { status: 409 });
    }

    // Re-snapshot forecast if date or time_slot changed
    let bookedScore = existing.booked_score;
    let bookedRating = existing.booked_rating;
    let bookedSummary = existing.booked_summary;
    let bookedPrecipProb = existing.booked_precip_prob;

    if (
      nextDate !== existing.showing_date ||
      nextSlot !== existing.time_slot
    ) {
      try {
        const weather = await getWeatherForCity(existing.city);
        const { ranked_slots } = buildWeekRecommendations(weather.payload);
        const matched = ranked_slots.find(
          (slot) => slot.date === nextDate && slot.time_slot === nextSlot
        );
        if (matched) {
          bookedScore = matched.score;
          bookedRating = matched.rating;
          bookedSummary = matched.reason;
          bookedPrecipProb = matched.precip_prob;
        }
      } catch {
        // Keep existing snapshot if Open-Meteo is unavailable
      }
    }

    const updated = await updateShowing(existing.id, {
      showing_date: nextDate,
      time_slot: nextSlot,
      property_address: nextAddress,
      agent_name: nextAgent,
      booked_score: bookedScore,
      booked_rating: bookedRating,
      booked_summary: bookedSummary,
      booked_precip_prob: bookedPrecipProb,
    });

    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error('[PATCH /api/showings error]', err);
    return NextResponse.json(
      { error: 'Unable to reschedule showing.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid showing ID.' }, { status: 400 });
    }

    await deleteShowing(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/showings error]', err);
    return NextResponse.json(
      { error: 'Unable to remove showing.' },
      { status: 500 }
    );
  }
}
