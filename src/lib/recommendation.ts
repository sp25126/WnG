import {
  formatDayLabel,
  formatWallClock12h,
  getSlotBounds,
  getTorontoNow,
  isSlotInPast,
  parseTimeMinutes,
  TorontoNow,
} from './toronto-time';
import {
  DailyPoint,
  DaySummary,
  HourlyPoint,
  SavedShowing,
  SlotRating,
  SlotRecommendation,
  TIME_SLOTS,
  TimeSlot,
  WeatherForecastPayload,
} from './types';

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 55) return 'Drizzle';
  if (code === 56 || code === 57) return 'Freezing drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed conditions';
}

function isSevereCode(code: number): boolean {
  return (
    code === 56 ||
    code === 57 ||
    code === 66 ||
    code === 67 ||
    code >= 95 ||
    code === 65 ||
    code === 75 ||
    code === 82
  );
}

export function ratingFromScore(score: number): SlotRating {
  if (score >= 70) return 'good';
  if (score >= 45) return 'fair';
  return 'poor';
}

/**
 * Scores a 2-hour daytime showing window (0-100) using factors that matter to a GTA realtor:
 * 1. Rain / snow / freezing precip (wet shoes, muddy floors, dreary photos)
 * 2. Wind & gusts (knocks down open-house A-frame signs)
 * 3. Temperature comfort
 * 4. Daylight vs sunset (crucial in GTA winter when sunset is ~4:40 PM)
 */
export function scoreSlot(
  date: string,
  slot: TimeSlot,
  points: HourlyPoint[],
  daily: DailyPoint | undefined,
  torontoNow: TorontoNow = getTorontoNow()
): SlotRecommendation {
  const { startHour, endHour, label } = getSlotBounds(slot);
  const past = isSlotInPast(date, slot, torontoNow);

  if (points.length === 0) {
    return {
      date,
      time_slot: slot,
      label,
      score: 50,
      rating: 'fair',
      reason: 'Hourly details unavailable for this window',
      temp_c: daily ? Math.round(daily.temp_max_c) : 0,
      precip_prob: daily?.precip_prob_max ?? 0,
      wind_kmh: daily ? Math.round(daily.wind_max_kmh) : 0,
      gusts_kmh: daily ? Math.round(daily.wind_max_kmh) : 0,
      is_past: past,
      is_dark: false,
    };
  }

  const avgTemp =
    points.reduce((sum, p) => sum + p.temperature_c, 0) / points.length;
  const maxPrecipProb = Math.max(...points.map((p) => p.precip_prob));
  const totalPrecipMm = points.reduce((sum, p) => sum + p.precip_mm, 0);
  const maxWind = Math.max(...points.map((p) => p.wind_kmh));
  const maxGusts = Math.max(...points.map((p) => p.gusts_kmh));
  const worstCode = Math.max(...points.map((p) => p.weather_code));

  let score = 100;
  const issues: string[] = [];

  // 1. Precipitation & icy conditions
  const hasFreezingPrecip =
    worstCode === 56 || worstCode === 57 || worstCode === 66 || worstCode === 67;
  const hasSnow =
    (worstCode >= 71 && worstCode <= 77) || worstCode === 85 || worstCode === 86;

  if (hasFreezingPrecip) {
    score -= 55;
    issues.push('Freezing rain / icy walkways');
  } else if (worstCode >= 95) {
    score -= 60;
    issues.push('Thunderstorms');
  } else if (totalPrecipMm >= 2.0 || maxPrecipProb >= 70) {
    score -= 45;
    issues.push(
      hasSnow
        ? `Snow likely (${maxPrecipProb}%)`
        : `Rain likely (${maxPrecipProb}%)`
    );
  } else if (totalPrecipMm >= 0.3 || maxPrecipProb >= 40) {
    score -= 22;
    issues.push(
      hasSnow
        ? `Chance of flurries (${maxPrecipProb}%)`
        : `Chance of rain (${maxPrecipProb}%)`
    );
  } else if (maxPrecipProb >= 20) {
    score -= 8;
  }

  // 2. Wind & gusts (open house signage & outdoor comfort)
  if (maxGusts >= 45 || maxWind >= 32) {
    score -= 25;
    issues.push(`Strong gusts (${Math.round(maxGusts)} km/h)`);
  } else if (maxGusts >= 32 || maxWind >= 22) {
    score -= 12;
    issues.push(`Breezy (${Math.round(maxGusts)} km/h gusts)`);
  }

  // 3. Temperature comfort
  if (avgTemp <= -10) {
    score -= 28;
    issues.push(`Bitter cold (${Math.round(avgTemp)}°C)`);
  } else if (avgTemp < 0) {
    score -= 14;
    issues.push(`Below freezing (${Math.round(avgTemp)}°C)`);
  } else if (avgTemp < 8) {
    score -= 5;
  } else if (avgTemp > 32) {
    score -= 15;
    issues.push(`Very hot (${Math.round(avgTemp)}°C)`);
  }

  // 4. Daylight check against sunset (natural light for photos & curb appeal)
  let isDark = false;
  if (daily?.sunset) {
    const sunsetMins = parseTimeMinutes(daily.sunset);
    const slotMidMins = ((startHour + endHour) / 2) * 60;
    const slotEndMins = endHour * 60;
    if (sunsetMins <= startHour * 60 + 20) {
      isDark = true;
      score -= 30;
      issues.push(`Dark (sunset ${formatWallClock12h(daily.sunset)})`);
    } else if (sunsetMins < slotMidMins || sunsetMins < slotEndMins - 30) {
      isDark = true;
      score -= 18;
      issues.push(`Dusk at ${formatWallClock12h(daily.sunset)}`);
    }
  }

  // Severe code floor cap
  if (isSevereCode(worstCode)) {
    score = Math.min(score, 35);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const rating = ratingFromScore(score);

  const roundedTemp = Math.round(avgTemp);
  let reason: string;
  if (issues.length === 0) {
    const sky =
      worstCode <= 2 ? 'Bright & dry' : worstCode === 3 ? 'Dry' : 'Dry';
    const windText = maxGusts >= 22 ? 'moderate breeze' : 'light wind';
    reason = `${sky}, ${roundedTemp}°C, ${windText}`;
  } else {
    const primaryIssues = issues.slice(0, 2).join(' · ');
    reason =
      issues.some((i) => i.includes('°C'))
        ? primaryIssues
        : `${primaryIssues}, ${roundedTemp}°C`;
  }

  return {
    date,
    time_slot: slot,
    label,
    score,
    rating,
    reason,
    temp_c: roundedTemp,
    precip_prob: maxPrecipProb,
    wind_kmh: Math.round(maxWind),
    gusts_kmh: Math.round(maxGusts),
    is_past: past,
    is_dark: isDark,
  };
}

export function buildWeekRecommendations(
  payload: WeatherForecastPayload,
  torontoNow: TorontoNow = getTorontoNow()
): { days: DaySummary[]; ranked_slots: SlotRecommendation[] } {
  const allSlots: SlotRecommendation[] = [];

  const days: DaySummary[] = payload.daily.slice(0, 7).map((d) => {
    const dayHourly = payload.hourly.filter((h) => h.time.startsWith(d.date));

    const slots: SlotRecommendation[] = TIME_SLOTS.map((slot) => {
      const { startHour, endHour } = getSlotBounds(slot);
      const slotPoints = dayHourly.filter((h) => {
        const hour = Number((h.time.split('T')[1] ?? '00').slice(0, 2));
        return hour >= startHour && hour < endHour;
      });
      return scoreSlot(d.date, slot, slotPoints, d, torontoNow);
    });

    allSlots.push(...slots);

    const upcomingDaySlots = slots.filter((s) => !s.is_past);
    const bestSlot =
      upcomingDaySlots.length > 0
        ? [...upcomingDaySlots].sort((a, b) => b.score - a.score)[0]
        : null;

    return {
      date: d.date,
      day_label: formatDayLabel(d.date, torontoNow.date),
      condition: describeWeatherCode(d.weather_code),
      weather_code: d.weather_code,
      temp_max_c: Math.round(d.temp_max_c),
      temp_min_c: Math.round(d.temp_min_c),
      precip_prob_max: d.precip_prob_max,
      wind_max_kmh: Math.round(d.wind_max_kmh),
      sunset_time: formatWallClock12h(d.sunset),
      best_slot: bestSlot,
      slots,
    };
  });

  // Rank upcoming slots best-to-worst (past slots pushed to end)
  const ranked_slots = [...allSlots].sort((a, b) => {
    if (a.is_past !== b.is_past) return a.is_past ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.date.localeCompare(b.date);
  });

  return { days, ranked_slots };
}

/**
 * Flags a saved showing if the forecast has degraded meaningfully since booking.
 */
export function detectForecastWorsened(
  booked: Pick<
    SavedShowing,
    'booked_score' | 'booked_rating' | 'booked_summary' | 'booked_precip_prob'
  >,
  current: SlotRecommendation | null
): { worsened: boolean; reason: string | null } {
  if (!current) {
    return { worsened: false, reason: null };
  }

  const droppedToPoor =
    booked.booked_rating !== 'poor' && current.rating === 'poor';
  const largeScoreDrop = booked.booked_score - current.score >= 20;
  const precipSpike =
    current.precip_prob - booked.booked_precip_prob >= 40 &&
    current.precip_prob >= 50;

  if (droppedToPoor || largeScoreDrop || precipSpike) {
    return {
      worsened: true,
      reason: `Booked at ${booked.booked_score}/100 (${booked.booked_summary}) → Now ${current.score}/100 (${current.reason})`,
    };
  }

  return { worsened: false, reason: null };
}
