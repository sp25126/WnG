import { TimeSlot } from './types';

export interface TorontoNow {
  date: string; // YYYY-MM-DD
  hour: number; // 0-23
  minute: number; // 0-59
}

export function getTorontoNow(now: Date = new Date()): TorontoNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const rawHour = Number(get('hour'));
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get('minute')),
  };
}

export function getSlotBounds(slot: TimeSlot): {
  startHour: number;
  endHour: number;
  label: string;
} {
  switch (slot) {
    case '10:00-12:00':
      return { startHour: 10, endHour: 12, label: '10 AM–12 PM' };
    case '12:00-14:00':
      return { startHour: 12, endHour: 14, label: '12–2 PM' };
    case '14:00-16:00':
      return { startHour: 14, endHour: 16, label: '2–4 PM' };
    case '16:00-18:00':
      return { startHour: 16, endHour: 18, label: '4–6 PM' };
  }
}

/**
 * Checks whether a showing slot has already ended (or has <= 30 min left) in America/Toronto.
 */
export function isSlotInPast(
  date: string,
  slot: TimeSlot,
  torontoNow: TorontoNow = getTorontoNow()
): boolean {
  if (date < torontoNow.date) return true;
  if (date > torontoNow.date) return false;
  const { endHour } = getSlotBounds(slot);
  const nowMinutes = torontoNow.hour * 60 + torontoNow.minute;
  return nowMinutes >= endHour * 60 - 30;
}

export function parseTimeMinutes(isoWallClock: string): number {
  const timePart = isoWallClock.split('T')[1] ?? '00:00';
  const [hStr, mStr] = timePart.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function formatWallClock12h(isoWallClock: string): string {
  const mins = parseTimeMinutes(isoWallClock);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDayLabel(
  dateStr: string,
  todayToronto: string = getTorontoNow().date
): string {
  if (dateStr === todayToronto) return 'Today';

  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

  const [ty, tm, td] = todayToronto.split('-').map(Number);
  const todayDt = new Date(Date.UTC(ty, tm - 1, td, 12, 0, 0));
  const diffDays = Math.round((dt.getTime() - todayDt.getTime()) / 86400000);
  if (diffDays === 1) return 'Tomorrow';

  return new Intl.DateTimeFormat('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}
