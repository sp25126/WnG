import { describe, expect, it } from 'vitest';
import { formatDayLabel, getTorontoNow, isSlotInPast } from '@/lib/toronto-time';

describe('toronto-time helpers', () => {
  it('converts UTC timestamps into America/Toronto wall-clock date and hour', () => {
    // 2026-12-02T03:30:00Z is 2026-12-01 22:30 EST (Toronto)
    const utcDate = new Date('2026-12-02T03:30:00Z');
    const toronto = getTorontoNow(utcDate);

    expect(toronto.date).toBe('2026-12-01');
    expect(toronto.hour).toBe(22);
    expect(toronto.minute).toBe(30);
  });

  it('detects elapsed daytime slots accurately in Toronto time', () => {
    const now = { date: '2026-12-02', hour: 11, minute: 35 };
    expect(isSlotInPast('2026-12-01', '14:00-16:00', now)).toBe(true);
    expect(isSlotInPast('2026-12-02', '10:00-12:00', now)).toBe(true); // <30m left
    expect(isSlotInPast('2026-12-02', '12:00-14:00', now)).toBe(false);
    expect(isSlotInPast('2026-12-03', '10:00-12:00', now)).toBe(false);
  });

  it('formats Today and Tomorrow labels relative to Toronto date', () => {
    expect(formatDayLabel('2026-12-02', '2026-12-02')).toBe('Today');
    expect(formatDayLabel('2026-12-03', '2026-12-02')).toBe('Tomorrow');
  });
});
