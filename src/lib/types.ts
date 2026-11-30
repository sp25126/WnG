export const LEAD_SOURCES = [
  'website',
  'instagram',
  'facebook',
  'phone',
  'referral',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'closed_won',
  'closed_lost',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface LeadNote {
  text: string;
  created_at: string;
  type?: 'agent' | 'system';
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  source: LeadSource;
  budget: number | null;
  looking_for: string | null;
  status: LeadStatus;
  notes: LeadNote[];
  submission_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateLeadInput {
  name: string;
  phone: string;
  email?: string | null;
  source: LeadSource;
  budget?: number | null;
  looking_for?: string | null;
  notes?: string | null;
}

export interface UpdateLeadInput {
  status?: LeadStatus;
  note?: string;
}

export interface ListLeadsQuery {
  status?: LeadStatus;
  source?: LeadSource;
  limit: number;
  cursor?: {
    created_at: string;
    id: string;
  };
}

export interface PaginatedLeadsResult {
  leads: Lead[];
  next_cursor: string | null;
  has_more: boolean;
}
