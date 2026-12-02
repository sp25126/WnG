'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudOff,
  Copy,
  Droplets,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  Wind,
} from 'lucide-react';
import { GTA_CITIES } from '@/lib/cities';
import type {
  EnrichedShowing,
  SlotRating,
  SlotRecommendation,
  TimeSlot,
  WeatherApiResponse,
} from '@/lib/types';
import { TIME_SLOTS } from '@/lib/types';

const SLOT_LABELS: Record<TimeSlot, string> = {
  '10:00-12:00': '10 AM–12 PM',
  '12:00-14:00': '12–2 PM',
  '14:00-16:00': '2–4 PM',
  '16:00-18:00': '4–6 PM',
};

function ratingBadgeStyle(rating: SlotRating): React.CSSProperties {
  if (rating === 'good') {
    return { backgroundColor: 'var(--good-bg)', color: 'var(--good-fg)' };
  }
  if (rating === 'fair') {
    return { backgroundColor: 'var(--fair-bg)', color: 'var(--fair-fg)' };
  }
  return { backgroundColor: 'var(--poor-bg)', color: 'var(--poor-fg)' };
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatTorontoTime(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

function downloadShowingIcs(s: EnrichedShowing) {
  const [startStr, endStr] = s.time_slot.split('-');
  const ymd = s.showing_date.replace(/-/g, '');
  const start = `${ymd}T${startStr.replace(':', '')}00`;
  const end = `${ymd}T${endStr.replace(':', '')}00`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GTA Showing Day Planner//EN',
    'BEGIN:VEVENT',
    `UID:${s.id}@showing-planner`,
    `DTSTART;TZID=America/Toronto:${start}`,
    `DTEND;TZID=America/Toronto:${end}`,
    `SUMMARY:Showing: ${s.property_address} (${s.city})`,
    `DESCRIPTION:Agent: ${s.agent_name} | Forecast: ${s.current_summary ?? s.booked_summary}`,
    `LOCATION:${s.property_address}, ${s.city}, ON`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `showing-${s.showing_date}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ShowingPlanner() {
  const [selectedCity, setSelectedCity] = useState<string>('Toronto');
  const [weather, setWeather] = useState<WeatherApiResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [showings, setShowings] = useState<EnrichedShowing[]>([]);
  const [showingsLoading, setShowingsLoading] = useState<boolean>(true);
  const [showingsError, setShowingsError] = useState<string | null>(null);

  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [showAllRanked, setShowAllRanked] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Saved showings filters & inline actions
  const [showingSearch, setShowingSearch] = useState('');
  const [worsenedOnly, setWorsenedOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState<TimeSlot>('12:00-14:00');
  const [busyShowingId, setBusyShowingId] = useState<string | null>(null);

  // Booking form state
  const [address, setAddress] = useState('');
  const [agentName, setAgentName] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlot, setBookingSlot] = useState<TimeSlot>('12:00-14:00');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadWeather = useCallback(async (city: string, force = false) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const qs = new URLSearchParams({ city });
      if (force) qs.set('force', 'true');
      const res = await fetch(`/api/weather?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error ?? 'Could not load weather forecast.');
      }
      setWeather(json);
      if (json.days?.length > 0) {
        setExpandedDay((prev) => prev ?? json.days[0].date);
        setBookingDate((prev) => prev || json.days[0].date);
      }
    } catch (err) {
      setWeather(null);
      setWeatherError(
        err instanceof Error
          ? err.message
          : 'Live weather forecast is unavailable right now.'
      );
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const refreshShowings = useCallback(async () => {
    try {
      const res = await fetch('/api/showings');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error ?? 'Could not load saved showings.');
      }
      setShowings(json.data ?? []);
      setShowingsError(null);
    } catch (err) {
      setShowingsError(
        err instanceof Error ? err.message : 'Unable to load saved showings.'
      );
    } finally {
      setShowingsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/weather?city=${encodeURIComponent(selectedCity)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error ?? 'Could not load weather forecast.');
        }
        return json as WeatherApiResponse;
      })
      .then((json) => {
        if (cancelled) return;
        setWeather(json);
        setWeatherError(null);
        if (json.days?.length > 0) {
          setExpandedDay((prev) => prev ?? json.days[0].date);
          setBookingDate((prev) => prev || json.days[0].date);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setWeather(null);
        setWeatherError(
          err instanceof Error
            ? err.message
            : 'Live weather forecast is unavailable right now.'
        );
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCity]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/showings')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error ?? 'Could not load saved showings.');
        }
        return (json.data ?? []) as EnrichedShowing[];
      })
      .then((rows) => {
        if (cancelled) return;
        setShowings(rows);
        setShowingsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setShowingsError(
          err instanceof Error ? err.message : 'Unable to load saved showings.'
        );
      })
      .finally(() => {
        if (!cancelled) setShowingsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handlePrefillSlot(slot: SlotRecommendation) {
    setBookingDate(slot.date);
    setBookingSlot(slot.time_slot);
    setFormMsg(null);
    document.getElementById('book-showing-card')?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }

  async function handleCopyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleSaveShowing(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg(null);
    setSaving(true);
    try {
      const res = await fetch('/api/showings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: selectedCity,
          property_address: address,
          showing_date: bookingDate,
          time_slot: bookingSlot,
          agent_name: agentName,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormMsg({ type: 'err', text: json?.error ?? 'Could not save showing.' });
        return;
      }
      setAddress('');
      setFormMsg({ type: 'ok', text: 'Showing saved to team schedule.' });
      await refreshShowings();
    } catch {
      setFormMsg({ type: 'err', text: 'Network error while saving showing.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleReschedule(
    id: string,
    nextDate: string,
    nextSlot: TimeSlot
  ) {
    setBusyShowingId(id);
    try {
      const res = await fetch(`/api/showings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showing_date: nextDate, time_slot: nextSlot }),
      });
      const json = await res.json();
      if (!res.ok) {
        setShowingsError(json?.error ?? 'Could not reschedule showing.');
        return;
      }
      setEditingId(null);
      await refreshShowings();
    } finally {
      setBusyShowingId(null);
    }
  }

  async function handleMoveToBestSlot(s: EnrichedShowing) {
    setBusyShowingId(s.id);
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(s.city)}`);
      const json = (await res.json()) as WeatherApiResponse;
      const best = json.ranked_slots?.find(
        (slot) =>
          !slot.is_past &&
          !(slot.date === s.showing_date && slot.time_slot === s.time_slot)
      );
      if (!best) {
        setShowingsError('No better upcoming slot found right now.');
        return;
      }
      await handleReschedule(s.id, best.date, best.time_slot);
    } finally {
      setBusyShowingId(null);
    }
  }

  async function handleDeleteShowing(id: string) {
    setBusyShowingId(id);
    try {
      const res = await fetch(`/api/showings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setShowings((prev) => prev.filter((s) => s.id !== id));
        setConfirmDeleteId(null);
      }
    } finally {
      setBusyShowingId(null);
    }
  }

  const upcomingRanked = useMemo(
    () => (weather?.ranked_slots ?? []).filter((s) => !s.is_past),
    [weather]
  );
  const visibleRanked = showAllRanked
    ? upcomingRanked
    : upcomingRanked.slice(0, 5);

  const filteredShowings = useMemo(() => {
    return showings.filter((s) => {
      if (worsenedOnly && !s.worsened) return false;
      if (showingSearch.trim()) {
        const q = showingSearch.toLowerCase();
        const hay = `${s.property_address} ${s.agent_name} ${s.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [showings, worsenedOnly, showingSearch]);

  const worsenedCount = useMemo(
    () => showings.filter((s) => s.worsened).length,
    [showings]
  );

  const todaySummary = weather?.days?.[0] ?? null;

  return (
    <div className="planner-shell">
      {/* Editorial Header */}
      <header
        style={{
          paddingBottom: 20,
          marginBottom: 24,
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h1
              className="display-serif"
              style={{
                fontSize: 'clamp(1.75rem, 3vw, 2.35rem)',
                fontWeight: 500,
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
              }}
            >
              Showing Day Planner
            </h1>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 4 }}>
              Greater Toronto Area open-house &amp; showing schedule in Eastern Time
            </p>
          </div>

          {weather && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {weather.cache.stale
                  ? `Offline cache ${formatTorontoTime(weather.fetched_at)}`
                  : `Updated ${formatTorontoTime(weather.fetched_at)} ET`}
              </span>
              <button
                type="button"
                onClick={() => loadWeather(selectedCity, true)}
                disabled={weatherLoading}
                title="Refresh forecast from Open-Meteo"
                style={{
                  minHeight: 34,
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                <RefreshCw size={13} strokeWidth={1.5} />
                Refresh
              </button>
            </div>
          )}
        </div>

        {/* City Picker */}
        <div
          role="tablist"
          aria-label="Select GTA city"
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
        >
          {GTA_CITIES.map((c) => {
            const active = c.name === selectedCity;
            return (
              <button
                key={c.name}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setWeatherLoading(true);
                  setWeatherError(null);
                  setSelectedCity(c.name);
                }}
                style={{
                  minHeight: 40,
                  padding: '8px 14px',
                  borderRadius: 999,
                  border: active
                    ? '1px solid var(--accent)'
                    : '1px solid var(--border-strong)',
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  color: active ? 'var(--accent-fg)' : 'var(--ink-primary)',
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </header>

      <div className="planner-grid">
        {/* Left Column: Daylight Strip + Best Slots + 7-Day Outlook */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {weatherError && (
            <div
              role="alert"
              style={{
                padding: 20,
                borderRadius: 12,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CloudOff size={18} strokeWidth={1.5} style={{ color: 'var(--poor-fg)' }} />
                <strong style={{ fontSize: 15 }}>Weather forecast unavailable</strong>
              </div>
              <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
                {weatherError}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => loadWeather(selectedCity, true)}
                  style={{
                    minHeight: 40,
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: '1px solid var(--border-strong)',
                    backgroundColor: 'var(--bg-surface)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 500,
                  }}
                >
                  <RefreshCw size={14} strokeWidth={1.5} />
                  Try again
                </button>
              </div>
            </div>
          )}

          {weatherLoading && (
            <div
              style={{
                padding: 24,
                borderRadius: 12,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              Loading 7-day forecast for {selectedCity}…
            </div>
          )}

          {/* Signature Daylight & Windows Strip for Today */}
          {!weatherLoading && todaySummary && (
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 12,
                padding: 20,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <div>
                  <h2 style={{ fontSize: 15, fontWeight: 600 }}>
                    {selectedCity} today
                  </h2>
                  <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                    {todaySummary.condition}, sunset at {todaySummary.sunset_time}
                  </p>
                </div>
                <span className="display-serif" style={{ fontSize: 28, fontWeight: 500 }}>
                  {todaySummary.temp_max_c}°C
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                  gap: 8,
                }}
              >
                {todaySummary.slots.map((s) => (
                  <button
                    key={s.time_slot}
                    type="button"
                    disabled={s.is_past}
                    onClick={() => handlePrefillSlot(s)}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: s.is_past ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                      opacity: s.is_past ? 0.55 : 1,
                      textAlign: 'left',
                      cursor: s.is_past ? 'default' : 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{s.label}</div>
                    <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          ...ratingBadgeStyle(s.rating),
                          padding: '1px 7px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 500,
                          textTransform: 'capitalize',
                        }}
                      >
                        {s.is_past ? 'Past' : s.rating}
                      </span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                        {s.temp_c}°
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Ranked Showing Slots */}
          {!weatherLoading && weather && (
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 12,
                padding: 20,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 14,
                }}
              >
                <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                  Best Showing Times in {weather.city}
                </h2>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Ranked best to worst
                </span>
              </div>

              {visibleRanked.length === 0 ? (
                <p style={{ color: 'var(--ink-muted)', fontSize: 14 }}>
                  No upcoming daytime slots available.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {visibleRanked.map((slot, idx) => {
                    const slotKey = `${slot.date}-${slot.time_slot}`;
                    const copyText = `${weather.city} showing window: ${formatShortDate(slot.date)}, ${slot.label} — ${slot.reason}`;
                    return (
                      <div
                        key={slotKey}
                        style={{
                          padding: '12px 10px',
                          borderTop: idx === 0 ? 'none' : '1px solid var(--border-hairline)',
                          backgroundColor: idx === 0 ? 'var(--bg-selected)' : 'transparent',
                          borderRadius: idx === 0 ? 8 : 0,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>
                              {formatShortDate(slot.date)}
                            </span>
                            <span style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
                              {slot.label}
                            </span>
                            <span
                              style={{
                                ...ratingBadgeStyle(slot.rating),
                                padding: '1px 8px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 500,
                                textTransform: 'capitalize',
                              }}
                            >
                              {slot.rating} ({slot.score})
                            </span>
                          </div>
                          <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 4 }}>
                            {slot.reason}
                          </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => handleCopyText(slotKey, copyText)}
                            title="Copy slot recommendation"
                            style={{
                              minHeight: 36,
                              padding: '6px 10px',
                              borderRadius: 6,
                              border: '1px solid var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 12,
                            }}
                          >
                            {copiedId === slotKey ? (
                              <Check size={13} strokeWidth={1.5} />
                            ) : (
                              <Copy size={13} strokeWidth={1.5} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrefillSlot(slot)}
                            style={{
                              minHeight: 36,
                              padding: '6px 12px',
                              borderRadius: 6,
                              border: '1px solid var(--border-strong)',
                              backgroundColor: 'var(--bg-surface)',
                              fontSize: 13,
                              fontWeight: 500,
                              cursor: 'pointer',
                            }}
                          >
                            Plan
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {upcomingRanked.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllRanked((v) => !v)}
                  style={{
                    marginTop: 12,
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent)',
                    fontWeight: 500,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  {showAllRanked
                    ? 'Show top 5 slots'
                    : `Show all ${upcomingRanked.length} upcoming slots`}
                </button>
              )}
            </section>
          )}

          {/* 7-Day Outlook */}
          {!weatherLoading && weather && (
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 12,
                padding: 20,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>
                7-Day Outlook
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {weather.days.map((day, idx) => {
                  const isOpen = expandedDay === day.date;
                  return (
                    <div
                      key={day.date}
                      style={{
                        borderTop: idx === 0 ? 'none' : '1px solid var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedDay(isOpen ? null : day.date)}
                        style={{
                          width: '100%',
                          padding: '12px 4px',
                          backgroundColor: 'transparent',
                          border: 'none',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {day.day_label}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                            {day.condition} (sunset {day.sunset_time})
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            fontSize: 13,
                          }}
                        >
                          <span
                            className="mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            <Droplets size={13} strokeWidth={1.5} />
                            {day.precip_prob_max}%
                          </span>
                          <span
                            className="mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            <Wind size={13} strokeWidth={1.5} />
                            {day.wind_max_kmh}
                          </span>
                          <span className="mono" style={{ fontWeight: 600 }}>
                            {day.temp_max_c}° / {day.temp_min_c}°
                          </span>
                          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </button>

                      {isOpen && (
                        <div
                          style={{
                            padding: '10px 0 14px',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                            gap: 8,
                          }}
                        >
                          {day.slots.map((s) => (
                            <div
                              key={s.time_slot}
                              style={{
                                padding: 10,
                                borderRadius: 8,
                                backgroundColor: 'var(--bg-subtle)',
                                opacity: s.is_past ? 0.55 : 1,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginBottom: 4,
                                }}
                              >
                                <span style={{ fontWeight: 600, fontSize: 13 }}>
                                  {s.label}
                                </span>
                                <span
                                  style={{
                                    ...ratingBadgeStyle(s.rating),
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 500,
                                    textTransform: 'capitalize',
                                  }}
                                >
                                  {s.is_past ? 'Past' : s.rating}
                                </span>
                              </div>
                              <p style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                                {s.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Book Showing + Team Schedule */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Save Showing Card */}
          <section
            id="book-showing-card"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 12,
              padding: 20,
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
              Save a Planned Showing
            </h2>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginBottom: 14 }}>
              Prevents double-bookings and tracks forecast changes.
            </p>

            <form
              onSubmit={handleSaveShowing}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <label style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                Property Address
                <input
                  required
                  placeholder="e.g. 142 Maple Ave, Brampton"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  style={{
                    display: 'block',
                    width: '100%',
                    minHeight: 42,
                    marginTop: 4,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                  }}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                  Date
                  <input
                    required
                    type="date"
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    style={{
                      display: 'block',
                      width: '100%',
                      minHeight: 42,
                      marginTop: 4,
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                </label>

                <label style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                  Time Slot
                  <select
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value as TimeSlot)}
                    style={{
                      display: 'block',
                      width: '100%',
                      minHeight: 42,
                      marginTop: 4,
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {SLOT_LABELS[slot]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                Agent Name
                <input
                  required
                  placeholder="e.g. Sarah Jenkins"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  style={{
                    display: 'block',
                    width: '100%',
                    minHeight: 42,
                    marginTop: 4,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                  }}
                />
              </label>

              {formMsg && (
                <p
                  style={{
                    fontSize: 13,
                    padding: '8px 10px',
                    borderRadius: 6,
                    backgroundColor:
                      formMsg.type === 'ok' ? 'var(--accent-tint)' : 'var(--poor-bg)',
                    color: formMsg.type === 'ok' ? 'var(--accent)' : 'var(--poor-fg)',
                  }}
                >
                  {formMsg.text}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                style={{
                  minHeight: 44,
                  marginTop: 4,
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {saving ? 'Saving…' : `Save Showing (${selectedCity})`}
              </button>
            </form>
          </section>

          {/* Upcoming Saved Showings */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 12,
              padding: 20,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                Upcoming Showings
              </h2>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {filteredShowings.length}
              </span>
            </div>

            {/* Search & Worsened Filter */}
            {showings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    strokeWidth={1.5}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--ink-muted)',
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Filter by address, agent, or city..."
                    value={showingSearch}
                    onChange={(e) => setShowingSearch(e.target.value)}
                    style={{
                      width: '100%',
                      minHeight: 38,
                      padding: '6px 10px 6px 32px',
                      borderRadius: 6,
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                </div>

                {worsenedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setWorsenedOnly((v) => !v)}
                    style={{
                      alignSelf: 'flex-start',
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: '1px solid var(--poor-fg)',
                      backgroundColor: worsenedOnly ? 'var(--poor-fg)' : 'var(--poor-bg)',
                      color: worsenedOnly ? 'var(--accent-fg)' : 'var(--poor-fg)',
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {worsenedOnly
                      ? `Showing ${worsenedCount} flagged`
                      : `Show ${worsenedCount} flagged only`}
                  </button>
                )}
              </div>
            )}

            {showingsLoading ? (
              <p style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                Loading saved showings…
              </p>
            ) : showingsError ? (
              <p style={{ fontSize: 14, color: 'var(--poor-fg)', marginBottom: 8 }}>
                {showingsError}
              </p>
            ) : filteredShowings.length === 0 ? (
              <p style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                {showings.length === 0
                  ? 'No upcoming showings planned yet. Pick a top time slot to book one.'
                  : 'No showings match your filter.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredShowings.map((s) => {
                  const isEditing = editingId === s.id;
                  const isConfirmingDelete = confirmDeleteId === s.id;
                  const isBusy = busyShowingId === s.id;
                  const shareText = `${s.property_address} (${s.city}) on ${formatShortDate(s.showing_date)} at ${SLOT_LABELS[s.time_slot]} — Agent: ${s.agent_name} — Forecast: ${s.current_summary ?? s.booked_summary}`;

                  return (
                    <div
                      key={s.id}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: s.worsened
                          ? '1px solid var(--poor-fg)'
                          : '1px solid var(--border-hairline)',
                        backgroundColor: s.worsened ? 'var(--poor-bg)' : 'var(--bg-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 14 }}>
                          {s.property_address}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            title="Copy showing details"
                            onClick={() => handleCopyText(s.id, shareText)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--ink-muted)',
                              padding: 4,
                            }}
                          >
                            {copiedId === s.id ? (
                              <Check size={14} strokeWidth={1.5} />
                            ) : (
                              <Copy size={14} strokeWidth={1.5} />
                            )}
                          </button>
                          <button
                            type="button"
                            title="Add to calendar (.ics)"
                            onClick={() => downloadShowingIcs(s)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--ink-muted)',
                              padding: 4,
                            }}
                          >
                            <CalendarPlus size={14} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            title="Reschedule showing"
                            onClick={() => {
                              setEditingId(isEditing ? null : s.id);
                              setEditDate(s.showing_date);
                              setEditSlot(s.time_slot);
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--ink-muted)',
                              padding: 4,
                            }}
                          >
                            <Pencil size={14} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            title="Remove showing"
                            onClick={() =>
                              setConfirmDeleteId(isConfirmingDelete ? null : s.id)
                            }
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--ink-muted)',
                              padding: 4,
                            }}
                          >
                            <Trash2 size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 10,
                          fontSize: 12,
                          color: 'var(--ink-secondary)',
                          marginTop: 4,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={12} strokeWidth={1.5} />
                          {s.city}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} strokeWidth={1.5} />
                          {formatShortDate(s.showing_date)}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={12} strokeWidth={1.5} />
                          {SLOT_LABELS[s.time_slot]}
                        </span>
                        <span>{s.agent_name}</span>
                      </div>

                      {/* Forecast status or Worsened alert */}
                      <div style={{ marginTop: 8, fontSize: 12 }}>
                        {s.worsened ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 6,
                                color: 'var(--poor-fg)',
                                fontWeight: 500,
                              }}
                            >
                              <AlertTriangle
                                size={14}
                                strokeWidth={1.75}
                                style={{ flexShrink: 0, marginTop: 2 }}
                              />
                              <span>Forecast turned bad: {s.worsened_reason}</span>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMoveToBestSlot(s)}
                              style={{
                                alignSelf: 'flex-start',
                                minHeight: 32,
                                padding: '4px 10px',
                                borderRadius: 6,
                                border: '1px solid var(--poor-fg)',
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--poor-fg)',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              Move to best slot
                              <ArrowRight size={13} strokeWidth={1.5} />
                            </button>
                          </div>
                        ) : s.current_summary ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            <Sun size={13} strokeWidth={1.5} />
                            <span>Current forecast: {s.current_summary}</span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--ink-muted)' }}>
                            Booked outlook: {s.booked_summary}
                          </span>
                        )}
                      </div>

                      {/* Inline Reschedule Controls */}
                      {isEditing && (
                        <div
                          style={{
                            marginTop: 10,
                            paddingTop: 10,
                            borderTop: '1px solid var(--border-hairline)',
                            display: 'flex',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border-strong)',
                              backgroundColor: 'var(--bg-surface)',
                              fontSize: 12,
                            }}
                          />
                          <select
                            value={editSlot}
                            onChange={(e) => setEditSlot(e.target.value as TimeSlot)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border-strong)',
                              backgroundColor: 'var(--bg-surface)',
                              fontSize: 12,
                            }}
                          >
                            {TIME_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>
                                {SLOT_LABELS[slot]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReschedule(s.id, editDate, editSlot)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 6,
                              border: 'none',
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-fg)',
                              fontSize: 12,
                              fontWeight: 500,
                              cursor: 'pointer',
                            }}
                          >
                            Save
                          </button>
                        </div>
                      )}

                      {/* Inline Delete Confirmation */}
                      {isConfirmingDelete && (
                        <div
                          style={{
                            marginTop: 10,
                            paddingTop: 10,
                            borderTop: '1px solid var(--border-hairline)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            fontSize: 12,
                          }}
                        >
                          <span style={{ color: 'var(--poor-fg)', fontWeight: 500 }}>
                            Remove this showing?
                          </span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              style={{
                                padding: '4px 10px',
                                borderRadius: 6,
                                border: '1px solid var(--border-strong)',
                                backgroundColor: 'var(--bg-surface)',
                                cursor: 'pointer',
                              }}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteShowing(s.id)}
                              style={{
                                padding: '4px 10px',
                                borderRadius: 6,
                                border: 'none',
                                backgroundColor: 'var(--poor-fg)',
                                color: 'var(--accent-fg)',
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
