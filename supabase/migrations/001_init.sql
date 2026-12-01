-- Task 2: Showing Day Planner Schema
-- Run this migration in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.weather_cache (
  city text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.saved_showings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city text NOT NULL CHECK (char_length(trim(city)) > 0),
  property_address text NOT NULL CHECK (char_length(trim(property_address)) > 0),
  showing_date date NOT NULL,
  time_slot text NOT NULL CHECK (time_slot IN ('10:00-12:00', '12:00-14:00', '14:00-16:00', '16:00-18:00')),
  agent_name text NOT NULL CHECK (char_length(trim(agent_name)) > 0),
  booked_score integer NOT NULL CHECK (booked_score BETWEEN 0 AND 100),
  booked_rating text NOT NULL CHECK (booked_rating IN ('good', 'fair', 'poor')),
  booked_summary text NOT NULL,
  booked_precip_prob integer NOT NULL CHECK (booked_precip_prob BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saved_showings_date_slot
  ON public.saved_showings (showing_date ASC, time_slot ASC, created_at DESC);

-- Enable Row Level Security with no public policies.
-- Server-side Next.js API routes authenticate via SUPABASE_SERVICE_ROLE_KEY.
ALTER TABLE public.weather_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_showings ENABLE ROW LEVEL SECURITY;
