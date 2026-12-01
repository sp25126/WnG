'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Clock,
  Droplets,
  MapPin,
  RefreshCw,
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

  // Booking form state
  const [address, setAddress] = useState('');
  const [agentName, setAgentName] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlot, setBookingSlot] = useState<TimeSlot>('12:00-14:00');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchWeather = useCallback(async (city: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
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

  const fetchShowings = useCallback(async () => {
    setShowingsLoading(true);
    setShowingsError(null);
    try {
      const res = await fetch('/api/showings');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error ?? 'Could not load saved showings.');
      }
      setShowings(json.data ?? []);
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
    const el = document.getElementById('book-showing-card');
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
      await fetchShowings();
    } catch {
      setFormMsg({ type: 'err', text: 'Network error while saving showing.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteShowing(id: string) {
    try {
      const res = await fetch(`/api/showings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setShowings((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // Ignore transient network errors on delete
    }
  }

  const upcomingRanked = (weather?.ranked_slots ?? []).filter((s) => !s.is_past);
  const visibleRanked = showAllRanked
    ? upcomingRanked
    : upcomingRanked.slice(0, 5);

  return (
    <div className="planner-shell">
      {/* Header */}
      <header style={{ marginBottom: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 12,
          }}
        >
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>
              Showing Day Planner
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              GTA open-house &amp; showing forecast · All times Toronto (ET)
            </p>
          </div>
          {weather && (
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {weather.cache.stale
                ? `Cached ${formatTorontoTime(weather.fetched_at)} (offline fallback)`
                : `Updated ${formatTorontoTime(weather.fetched_at)} ET`}
            </span>
          )}
        </div>

        {/* City Picker */}
        <div
          role="tablist"
          aria-label="Select GTA city"
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
          }}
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
                  color: active ? 'var(--accent-fg)' : 'var(--text-primary)',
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
        {/* Left Column: Recommendations + 7-Day Outlook */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Weather Error State */}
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
              <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                {weatherError}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => fetchWeather(selectedCity)}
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
                    fontSize: 14,
                  }}
                >
                  <RefreshCw size={14} strokeWidth={1.5} />
                  Try again
                </button>
              </div>
            </div>
          )}

          {/* Weather Loading State */}
          {weatherLoading && (
            <div
              style={{
                padding: 24,
                borderRadius: 12,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              Loading 7-day forecast for {selectedCity}…
            </div>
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
                  marginBottom: 12,
                }}
              >
                <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                  Best Showing Times in {weather.city}
                </h2>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Ranked best to worst
                </span>
              </div>

              {visibleRanked.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                  No upcoming daytime slots available.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {visibleRanked.map((slot, idx) => (
                    <div
                      key={`${slot.date}-${slot.time_slot}`}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: '1px solid var(--border-hairline)',
                        backgroundColor:
                          idx === 0 ? 'var(--bg-selected)' : 'var(--bg-surface)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>
                            {formatShortDate(slot.date)} · {slot.label}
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
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                          {slot.reason}
                        </p>
                      </div>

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
                  ))}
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

          {/* 7-Day Forecast */}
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {weather.days.map((day) => {
                  const isOpen = expandedDay === day.date;
                  return (
                    <div
                      key={day.date}
                      style={{
                        border: '1px solid var(--border-hairline)',
                        borderRadius: 8,
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedDay(isOpen ? null : day.date)}
                        style={{
                          width: '100%',
                          padding: 12,
                          backgroundColor: 'var(--bg-surface)',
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
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {day.condition} · Sunset {day.sunset_time}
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
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)' }}
                          >
                            <Droplets size={13} strokeWidth={1.5} />
                            {day.precip_prob_max}%
                          </span>
                          <span
                            className="mono"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)' }}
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
                            padding: 12,
                            backgroundColor: 'var(--bg-subtle)',
                            borderTop: '1px solid var(--border-hairline)',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                            gap: 8,
                          }}
                        >
                          {day.slots.map((s) => (
                            <div
                              key={s.time_slot}
                              style={{
                                padding: 10,
                                borderRadius: 6,
                                backgroundColor: 'var(--bg-surface)',
                                border: '1px solid var(--border-hairline)',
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
                              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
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

        {/* Right Column: Save Showing Form + Upcoming Team Showings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
              Shared with your team · Tracks forecast changes automatically.
            </p>

            <form
              onSubmit={handleSaveShowing}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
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
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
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

                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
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

              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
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
                marginBottom: 12,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                Upcoming Saved Showings
              </h2>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {showings.length}
              </span>
            </div>

            {showingsLoading ? (
              <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                Loading saved showings…
              </p>
            ) : showingsError ? (
              <p style={{ fontSize: 14, color: 'var(--poor-fg)' }}>{showingsError}</p>
            ) : showings.length === 0 ? (
              <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                No upcoming showings planned yet. Pick a top time slot to book one.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {showings.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: s.worsened
                        ? '1px solid var(--poor-fg)'
                        : '1px solid var(--border-hairline)',
                      backgroundColor: s.worsened ? 'var(--poor-bg)' : 'var(--bg-surface)',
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
                      <button
                        type="button"
                        aria-label={`Remove showing at ${s.property_address}`}
                        onClick={() => handleDeleteShowing(s.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--text-muted)',
                          padding: 4,
                        }}
                      >
                        <Trash2 size={14} strokeWidth={1.5} />
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 10,
                        fontSize: 12,
                        color: 'var(--text-secondary)',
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
                      <span>Agent: {s.agent_name}</span>
                    </div>

                    <div style={{ marginTop: 8, fontSize: 12 }}>
                      {s.worsened ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 6,
                            color: 'var(--poor-fg)',
                            fontWeight: 500,
                          }}
                        >
                          <AlertTriangle size={14} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>Forecast turned bad: {s.worsened_reason}</span>
                        </div>
                      ) : s.current_summary ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <Sun size={13} strokeWidth={1.5} />
                          <span>Current forecast: {s.current_summary}</span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>
                          Booked outlook: {s.booked_summary}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
