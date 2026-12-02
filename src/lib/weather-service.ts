import { findCity } from './cities';
import { fetchOpenMeteoForecast } from './open-meteo';
import { getSupabaseAdmin } from './supabase';
import { CityConfig, WeatherForecastPayload } from './types';

export const WEATHER_CACHE_TTL_MS = 45 * 60 * 1000; // 45 minutes

export interface CachedWeatherRow {
  city: string;
  payload: WeatherForecastPayload;
  fetched_at: string;
}

export interface WeatherCacheStore {
  get(city: string): Promise<CachedWeatherRow | null>;
  set(
    city: string,
    payload: WeatherForecastPayload,
    fetchedAt: string
  ): Promise<void>;
}

export class SupabaseWeatherCacheStore implements WeatherCacheStore {
  async get(city: string): Promise<CachedWeatherRow | null> {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('weather_cache')
      .select('city, payload, fetched_at')
      .eq('city', city)
      .maybeSingle<CachedWeatherRow>();

    if (error) {
      console.warn('[weather_cache read error]', error.message);
      return null;
    }
    return data ?? null;
  }

  async set(
    city: string,
    payload: WeatherForecastPayload,
    fetchedAt: string
  ): Promise<void> {
    const db = getSupabaseAdmin();
    const { error } = await db.from('weather_cache').upsert(
      {
        city,
        payload,
        fetched_at: fetchedAt,
      },
      { onConflict: 'city' }
    );
    if (error) {
      console.warn('[weather_cache write error]', error.message);
    }
  }
}

export interface WeatherServiceDeps {
  cacheStore?: WeatherCacheStore;
  fetcher?: (city: CityConfig) => Promise<WeatherForecastPayload>;
  nowMs?: () => number;
  forceRefresh?: boolean;
}

export interface WeatherServiceResult {
  payload: WeatherForecastPayload;
  fetched_at: string;
  hit: boolean;
  stale: boolean;
}

export class WeatherUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherUnavailableError';
  }
}

export async function getWeatherForCity(
  cityName: string,
  deps: WeatherServiceDeps = {}
): Promise<WeatherServiceResult> {
  const city = findCity(cityName);
  if (!city) {
    throw new Error(`Unsupported city: ${cityName}`);
  }

  const cacheStore = deps.cacheStore ?? new SupabaseWeatherCacheStore();
  const fetcher = deps.fetcher ?? fetchOpenMeteoForecast;
  const nowMs = deps.nowMs ?? (() => Date.now());

  const cached = await cacheStore.get(city.name);
  if (cached && !deps.forceRefresh) {
    const ageMs = nowMs() - new Date(cached.fetched_at).getTime();
    if (ageMs >= 0 && ageMs < WEATHER_CACHE_TTL_MS) {
      return {
        payload: cached.payload,
        fetched_at: cached.fetched_at,
        hit: true,
        stale: false,
      };
    }
  }

  try {
    const fresh = await fetcher(city);
    const fetchedAt = new Date(nowMs()).toISOString();
    await cacheStore.set(city.name, fresh, fetchedAt);
    return {
      payload: fresh,
      fetched_at: fetchedAt,
      hit: false,
      stale: false,
    };
  } catch (err) {
    if (cached) {
      return {
        payload: cached.payload,
        fetched_at: cached.fetched_at,
        hit: true,
        stale: true,
      };
    }
    throw new WeatherUnavailableError(
      err instanceof Error ? err.message : 'Weather service unavailable'
    );
  }
}
