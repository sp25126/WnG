import { describe, expect, it, vi } from 'vitest';
import { WeatherForecastPayload } from '@/lib/types';
import {
  CachedWeatherRow,
  getWeatherForCity,
  WEATHER_CACHE_TTL_MS,
  WeatherCacheStore,
  WeatherUnavailableError,
} from '@/lib/weather-service';

const SAMPLE_PAYLOAD: WeatherForecastPayload = {
  city: 'Toronto',
  timezone: 'America/Toronto',
  daily: [],
  hourly: [],
};

function makeMemoryCache(initial?: CachedWeatherRow): WeatherCacheStore {
  const map = new Map<string, CachedWeatherRow>();
  if (initial) map.set(initial.city, initial);
  return {
    async get(city) {
      return map.get(city) ?? null;
    },
    async set(city, payload, fetched_at) {
      map.set(city, { city, payload, fetched_at });
    },
  };
}

describe('getWeatherForCity caching behavior', () => {
  it('returns cached data without calling Open-Meteo when cache is fresh', async () => {
    const now = 1_764_600_000_000;
    const cache = makeMemoryCache({
      city: 'Toronto',
      payload: SAMPLE_PAYLOAD,
      fetched_at: new Date(now - 10 * 60 * 1000).toISOString(),
    });
    const fetcher = vi.fn();

    const result = await getWeatherForCity('Toronto', {
      cacheStore: cache,
      fetcher,
      nowMs: () => now,
    });

    expect(result.hit).toBe(true);
    expect(result.stale).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refreshes from Open-Meteo when cache TTL has expired', async () => {
    const now = 1_764_600_000_000;
    const cache = makeMemoryCache({
      city: 'Toronto',
      payload: SAMPLE_PAYLOAD,
      fetched_at: new Date(now - WEATHER_CACHE_TTL_MS - 1000).toISOString(),
    });
    const fetcher = vi.fn().mockResolvedValue(SAMPLE_PAYLOAD);

    const result = await getWeatherForCity('Toronto', {
      cacheStore: cache,
      fetcher,
      nowMs: () => now,
    });

    expect(result.hit).toBe(false);
    expect(result.stale).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back to stale cache if Open-Meteo fails', async () => {
    const now = 1_764_600_000_000;
    const cache = makeMemoryCache({
      city: 'Toronto',
      payload: SAMPLE_PAYLOAD,
      fetched_at: new Date(now - WEATHER_CACHE_TTL_MS - 1000).toISOString(),
    });
    const fetcher = vi.fn().mockRejectedValue(new Error('Network timeout'));

    const result = await getWeatherForCity('Toronto', {
      cacheStore: cache,
      fetcher,
      nowMs: () => now,
    });

    expect(result.hit).toBe(true);
    expect(result.stale).toBe(true);
  });

  it('bypasses fresh cache when forceRefresh is true', async () => {
    const now = 1_764_600_000_000;
    const cache = makeMemoryCache({
      city: 'Toronto',
      payload: SAMPLE_PAYLOAD,
      fetched_at: new Date(now - 5 * 60 * 1000).toISOString(),
    });
    const fetcher = vi.fn().mockResolvedValue(SAMPLE_PAYLOAD);

    const result = await getWeatherForCity('Toronto', {
      cacheStore: cache,
      fetcher,
      nowMs: () => now,
      forceRefresh: true,
    });

    expect(result.hit).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('throws WeatherUnavailableError when uncached and Open-Meteo is down', async () => {
    const cache = makeMemoryCache();
    const fetcher = vi.fn().mockRejectedValue(new Error('503 Service Unavailable'));

    await expect(
      getWeatherForCity('Toronto', { cacheStore: cache, fetcher })
    ).rejects.toThrowError(WeatherUnavailableError);
  });
});
