import { describe, expect, it } from 'vitest';
import {
  buildWeekRecommendations,
  detectForecastWorsened,
  scoreSlot,
} from '@/lib/recommendation';
import { TorontoNow } from '@/lib/toronto-time';
import { DailyPoint, HourlyPoint, WeatherForecastPayload } from '@/lib/types';

const TORONTO_MORNING: TorontoNow = {
  date: '2026-12-02',
  hour: 8,
  minute: 0,
};

function makeDaily(date: string, sunset = `${date}T16:42`): DailyPoint {
  return {
    date,
    weather_code: 1,
    temp_max_c: 12,
    temp_min_c: 4,
    precip_prob_max: 10,
    wind_max_kmh: 12,
    sunrise: `${date}T07:32`,
    sunset,
  };
}

function makeHourly(
  date: string,
  hours: number[],
  overrides: Partial<HourlyPoint> = {}
): HourlyPoint[] {
  return hours.map((h) => ({
    time: `${date}T${String(h).padStart(2, '0')}:00`,
    temperature_c: 12,
    apparent_temperature_c: 11,
    precip_prob: 5,
    precip_mm: 0,
    weather_code: 1,
    wind_kmh: 10,
    gusts_kmh: 15,
    ...overrides,
  }));
}

describe('scoreSlot & recommendation engine', () => {
  it('scores a dry, mild, light-wind midday slot as good', () => {
    const date = '2026-12-02';
    const result = scoreSlot(
      date,
      '12:00-14:00',
      makeHourly(date, [12, 13]),
      makeDaily(date),
      TORONTO_MORNING
    );

    expect(result.rating).toBe('good');
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.reason).toContain('Bright & dry');
    expect(result.is_dark).toBe(false);
    expect(result.is_past).toBe(false);
  });

  it('penalizes heavy rain and strong gusts into poor rating', () => {
    const date = '2026-12-02';
    const result = scoreSlot(
      date,
      '12:00-14:00',
      makeHourly(date, [12, 13], {
        precip_prob: 85,
        precip_mm: 3.5,
        weather_code: 63,
        wind_kmh: 35,
        gusts_kmh: 52,
        temperature_c: 5,
      }),
      makeDaily(date),
      TORONTO_MORNING
    );

    expect(result.rating).toBe('poor');
    expect(result.score).toBeLessThan(45);
    expect(result.reason).toContain('Rain likely');
    expect(result.reason).toContain('Strong gusts');
  });

  it('penalizes freezing rain / icy walkways heavily', () => {
    const date = '2026-12-02';
    const result = scoreSlot(
      date,
      '10:00-12:00',
      makeHourly(date, [10, 11], {
        temperature_c: -1,
        precip_prob: 70,
        precip_mm: 1.5,
        weather_code: 66,
      }),
      makeDaily(date),
      TORONTO_MORNING
    );

    expect(result.rating).toBe('poor');
    expect(result.score).toBeLessThanOrEqual(35);
    expect(result.reason).toContain('Freezing rain');
  });

  it('penalizes winter 4-6 PM slots after 4:42 PM sunset', () => {
    const date = '2026-12-02';
    const result = scoreSlot(
      date,
      '16:00-18:00',
      makeHourly(date, [16, 17]),
      makeDaily(date, `${date}T16:42`),
      TORONTO_MORNING
    );

    expect(result.is_dark).toBe(true);
    expect(result.reason).toContain('Dusk at');
  });

  it('ranks best upcoming slots first and pushes past slots to the end', () => {
    const date1 = '2026-12-02';
    const date2 = '2026-12-03';
    const afternoonNow: TorontoNow = { date: date1, hour: 13, minute: 0 };

    const payload: WeatherForecastPayload = {
      city: 'Toronto',
      timezone: 'America/Toronto',
      daily: [makeDaily(date1), makeDaily(date2)],
      hourly: [
        ...makeHourly(date1, [10, 11, 12, 13, 14, 15, 16, 17], {
          precip_prob: 80,
          precip_mm: 2.5,
          weather_code: 63,
        }),
        ...makeHourly(date2, [10, 11, 12, 13, 14, 15, 16, 17]),
      ],
    };

    const { ranked_slots } = buildWeekRecommendations(payload, afternoonNow);
    // Top slot must come from sunny date2 and not be marked past
    expect(ranked_slots[0].date).toBe(date2);
    expect(ranked_slots[0].rating).toBe('good');
    expect(ranked_slots[0].is_past).toBe(false);
    // 10-12 on date1 is in the past at 1 PM Toronto time and pushed to bottom
    const last = ranked_slots[ranked_slots.length - 1];
    expect(last.date).toBe(date1);
    expect(last.time_slot).toBe('10:00-12:00');
    expect(last.is_past).toBe(true);
  });

  it('flags saved showings whose forecast has worsened since booking', () => {
    const currentPoor = scoreSlot(
      '2026-12-04',
      '12:00-14:00',
      makeHourly('2026-12-04', [12, 13], {
        precip_prob: 80,
        precip_mm: 3,
        weather_code: 63,
        gusts_kmh: 48,
      }),
      makeDaily('2026-12-04'),
      TORONTO_MORNING
    );

    const check = detectForecastWorsened(
      {
        booked_score: 92,
        booked_rating: 'good',
        booked_summary: 'Bright & dry, 10°C, light wind',
        booked_precip_prob: 5,
      },
      currentPoor
    );

    expect(check.worsened).toBe(true);
    expect(check.reason).toContain('92/100');
  });
});
