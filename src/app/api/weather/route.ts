import { NextResponse } from 'next/server';
import { findCity, GTA_CITIES } from '@/lib/cities';
import { buildWeekRecommendations } from '@/lib/recommendation';
import {
  getWeatherForCity,
  WeatherUnavailableError,
} from '@/lib/weather-service';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cityParam = searchParams.get('city') ?? 'Toronto';
  const forceRefresh = searchParams.get('force') === 'true';
  const city = findCity(cityParam);

  if (!city) {
    return NextResponse.json(
      {
        error: `Unknown city '${cityParam}'. Choose one of: ${GTA_CITIES.map((c) => c.name).join(', ')}.`,
      },
      { status: 400 }
    );
  }

  try {
    const result = await getWeatherForCity(city.name, { forceRefresh });
    const { days, ranked_slots } = buildWeekRecommendations(result.payload);

    return NextResponse.json({
      city: city.name,
      timezone: 'America/Toronto',
      fetched_at: result.fetched_at,
      cache: {
        hit: result.hit,
        stale: result.stale,
      },
      days,
      ranked_slots,
    });
  } catch (err) {
    if (err instanceof WeatherUnavailableError) {
      return NextResponse.json(
        {
          error:
            'Live weather forecast is temporarily unavailable. Saved showings still work.',
        },
        { status: 503 }
      );
    }
    console.error('[/api/weather error]', err);
    return NextResponse.json(
      { error: 'Unable to load weather right now.' },
      { status: 500 }
    );
  }
}
