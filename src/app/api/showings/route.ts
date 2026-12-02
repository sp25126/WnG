import { NextResponse } from 'next/server';
import { z } from 'zod';
import { findCity } from '@/lib/cities';
import {
  buildWeekRecommendations,
  detectForecastWorsened,
} from '@/lib/recommendation';
import {
  createShowing,
  findConflictingShowing,
  listUpcomingShowings,
} from '@/lib/showings-repo';
import { isSlotInPast } from '@/lib/toronto-time';
import { EnrichedShowing, SlotRecommendation, TIME_SLOTS } from '@/lib/types';
import { getWeatherForCity } from '@/lib/weather-service';

const createShowingSchema = z.object({
  city: z.string().trim().min(1, 'City is required'),
  property_address: z
    .string()
    .trim()
    .min(3, 'Property address is required')
    .max(200),
  showing_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  time_slot: z.enum(TIME_SLOTS),
  agent_name: z.string().trim().min(1, 'Agent name is required').max(100),
});

export async function GET() {
  try {
    const showings = await listUpcomingShowings();
    const uniqueCities = [...new Set(showings.map((s) => s.city))];

    const citySlotsMap = new Map<string, SlotRecommendation[]>();
    await Promise.all(
      uniqueCities.map(async (city) => {
        try {
          const weather = await getWeatherForCity(city);
          const { ranked_slots } = buildWeekRecommendations(weather.payload);
          citySlotsMap.set(city, ranked_slots);
        } catch {
          // If weather API is down, still return saved showings without crashing
          citySlotsMap.set(city, []);
        }
      })
    );

    const enriched: EnrichedShowing[] = showings.map((s) => {
      const slots = citySlotsMap.get(s.city) ?? [];
      const current =
        slots.find(
          (slot) =>
            slot.date === s.showing_date && slot.time_slot === s.time_slot
        ) ?? null;

      const drift = detectForecastWorsened(s, current);
      return {
        ...s,
        current_score: current?.score ?? null,
        current_rating: current?.rating ?? null,
        current_summary: current?.reason ?? null,
        current_precip_prob: current?.precip_prob ?? null,
        worsened: drift.worsened,
        worsened_reason: drift.reason,
      };
    });

    return NextResponse.json({ data: enriched });
  } catch (err) {
    console.error('[GET /api/showings error]', err);
    return NextResponse.json(
      { error: 'Unable to load saved showings right now.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = createShowingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid showing input.' },
        { status: 400 }
      );
    }

    const city = findCity(parsed.data.city);
    if (!city) {
      return NextResponse.json(
        { error: `Unsupported city '${parsed.data.city}'.` },
        { status: 400 }
      );
    }

    if (isSlotInPast(parsed.data.showing_date, parsed.data.time_slot)) {
      return NextResponse.json(
        { error: 'Cannot book a showing slot that has already passed in Toronto time.' },
        { status: 400 }
      );
    }

    const conflict = await findConflictingShowing({
      city: city.name,
      property_address: parsed.data.property_address,
      showing_date: parsed.data.showing_date,
      time_slot: parsed.data.time_slot,
      agent_name: parsed.data.agent_name,
    });
    if (conflict) {
      return NextResponse.json({ error: conflict }, { status: 409 });
    }

    // Snapshot current forecast at booking time (non-fatal if weather service is down)
    let bookedScore = 60;
    let bookedRating: 'good' | 'fair' | 'poor' = 'fair';
    let bookedSummary = 'Forecast unavailable at booking';
    let bookedPrecipProb = 0;

    try {
      const weather = await getWeatherForCity(city.name);
      const { ranked_slots } = buildWeekRecommendations(weather.payload);
      const matched = ranked_slots.find(
        (slot) =>
          slot.date === parsed.data.showing_date &&
          slot.time_slot === parsed.data.time_slot
      );
      if (matched) {
        bookedScore = matched.score;
        bookedRating = matched.rating;
        bookedSummary = matched.reason;
        bookedPrecipProb = matched.precip_prob;
      }
    } catch {
      // Allow booking even if Open-Meteo is down
    }

    const created = await createShowing({
      city: city.name,
      property_address: parsed.data.property_address,
      showing_date: parsed.data.showing_date,
      time_slot: parsed.data.time_slot,
      agent_name: parsed.data.agent_name,
      booked_score: bookedScore,
      booked_rating: bookedRating,
      booked_summary: bookedSummary,
      booked_precip_prob: bookedPrecipProb,
    });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/showings error]', err);
    return NextResponse.json(
      { error: 'Could not save showing. Please try again.' },
      { status: 500 }
    );
  }
}
