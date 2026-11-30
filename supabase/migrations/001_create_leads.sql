-- Real Estate Leads API Schema
-- Run this migration in Supabase SQL Editor or via Supabase CLI.

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  phone text NOT NULL UNIQUE,
  email text,
  source text NOT NULL CHECK (source IN ('website', 'instagram', 'facebook', 'phone', 'referral')),
  budget integer CHECK (budget IS NULL OR budget >= 0),
  looking_for text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'closed_won', 'closed_lost')),
  notes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(notes) = 'array'),
  submission_count integer NOT NULL DEFAULT 1 CHECK (submission_count >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast filtered listing and keyset (cursor) pagination at scale
CREATE INDEX IF NOT EXISTS idx_leads_created_id
  ON public.leads (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_leads_status_source_created
  ON public.leads (status, source, created_at DESC, id DESC);

-- Automatically keep updated_at current on every row modification
CREATE OR REPLACE FUNCTION public.set_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_leads_updated_at();

-- Enable Row Level Security with no public policies.
-- Server-side Next.js API routes authenticate via SUPABASE_SERVICE_ROLE_KEY.
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
