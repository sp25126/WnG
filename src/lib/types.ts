export const TIME_SLOTS = [
  '10:00-12:00',
  '12:00-14:00',
  '14:00-16:00',
  '16:00-18:00',
] as const;

export type TimeSlot = (typeof TIME_SLOTS)[number];

export type SlotRating = 'good' | 'fair' | 'poor';

export interface CityConfig {
  name: string;
  latitude: number;
  longitude: number;
}

export interface HourlyPoint {
  time: string; // YYYY-MM-DDTHH:00 (America/Toronto wall clock)
  temperature_c: number;
  apparent_temperature_c: number;
  precip_prob: number; // 0-100
  precip_mm: number;
  weather_code: number;
  wind_kmh: number;
  gusts_kmh: number;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD (America/Toronto)
  weather_code: number;
  temp_max_c: number;
  temp_min_c: number;
  precip_prob_max: number;
  wind_max_kmh: number;
  sunrise: string; // YYYY-MM-DDTHH:MM
  sunset: string; // YYYY-MM-DDTHH:MM
}

export interface SlotRecommendation {
  date: string;
  time_slot: TimeSlot;
  label: string;
  score: number; // 0-100
  rating: SlotRating;
  reason: string;
  temp_c: number;
  precip_prob: number;
  wind_kmh: number;
  gusts_kmh: number;
  is_past: boolean;
  is_dark: boolean;
}

export interface DaySummary {
  date: string;
  day_label: string;
  condition: string;
  weather_code: number;
  temp_max_c: number;
  temp_min_c: number;
  precip_prob_max: number;
  wind_max_kmh: number;
  sunset_time: string;
  best_slot: SlotRecommendation | null;
  slots: SlotRecommendation[];
}

export interface WeatherForecastPayload {
  city: string;
  timezone: 'America/Toronto';
  daily: DailyPoint[];
  hourly: HourlyPoint[];
}

export interface WeatherApiResponse {
  city: string;
  timezone: 'America/Toronto';
  fetched_at: string;
  cache: {
    hit: boolean;
    stale: boolean;
  };
  days: DaySummary[];
  ranked_slots: SlotRecommendation[];
}

export interface SavedShowing {
  id: string;
  city: string;
  property_address: string;
  showing_date: string; // YYYY-MM-DD
  time_slot: TimeSlot;
  agent_name: string;
  booked_score: number;
  booked_rating: SlotRating;
  booked_summary: string;
  booked_precip_prob: number;
  created_at: string;
}

export interface EnrichedShowing extends SavedShowing {
  current_score: number | null;
  current_rating: SlotRating | null;
  current_summary: string | null;
  current_precip_prob: number | null;
  worsened: boolean;
  worsened_reason: string | null;
}
