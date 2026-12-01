import { CityConfig, DailyPoint, HourlyPoint, WeatherForecastPayload } from './types';

interface OpenMeteoResponse {
  hourly?: {
    time: string[];
    temperature_2m: number[];
    apparent_temperature: number[];
    precipitation_probability: number[];
    precipitation: number[];
    weather_code: number[];
    wind_speed_10m: number[];
    wind_gusts_10m: number[];
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
    sunrise: string[];
    sunset: string[];
  };
}

export async function fetchOpenMeteoForecast(
  city: CityConfig,
  timeoutMs: number = 6000
): Promise<WeatherForecastPayload> {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    timezone: 'America/Toronto',
    forecast_days: '7',
    hourly: [
      'temperature_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'wind_gusts_10m',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'sunrise',
      'sunset',
    ].join(','),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      {
        signal: controller.signal,
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      throw new Error(`Open-Meteo returned HTTP ${res.status}`);
    }

    const raw = (await res.json()) as OpenMeteoResponse;
    if (!raw.hourly?.time || !raw.daily?.time) {
      throw new Error('Open-Meteo response missing hourly or daily data');
    }

    const hourly: HourlyPoint[] = raw.hourly.time.map((t, i) => ({
      time: t,
      temperature_c: raw.hourly!.temperature_2m[i] ?? 0,
      apparent_temperature_c: raw.hourly!.apparent_temperature[i] ?? 0,
      precip_prob: raw.hourly!.precipitation_probability[i] ?? 0,
      precip_mm: raw.hourly!.precipitation[i] ?? 0,
      weather_code: raw.hourly!.weather_code[i] ?? 0,
      wind_kmh: raw.hourly!.wind_speed_10m[i] ?? 0,
      gusts_kmh: raw.hourly!.wind_gusts_10m[i] ?? 0,
    }));

    const daily: DailyPoint[] = raw.daily.time.map((d, i) => ({
      date: d,
      weather_code: raw.daily!.weather_code[i] ?? 0,
      temp_max_c: raw.daily!.temperature_2m_max[i] ?? 0,
      temp_min_c: raw.daily!.temperature_2m_min[i] ?? 0,
      precip_prob_max: raw.daily!.precipitation_probability_max[i] ?? 0,
      wind_max_kmh: raw.daily!.wind_speed_10m_max[i] ?? 0,
      sunrise: raw.daily!.sunrise[i] ?? `${d}T07:30`,
      sunset: raw.daily!.sunset[i] ?? `${d}T16:45`,
    }));

    return {
      city: city.name,
      timezone: 'America/Toronto',
      daily,
      hourly,
    };
  } finally {
    clearTimeout(timer);
  }
}
