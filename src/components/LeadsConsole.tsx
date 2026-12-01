'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import type { Lead, LeadSource, LeadStatus } from '@/lib/types';

const DEMO_LEADS: Lead[] = [
  {
    id: 'a1b2c3d4-1111-4000-8000-000000000001',
    name: 'Maya Patel',
    phone: '+14165550192',
    email: 'maya.patel@example.com',
    source: 'website',
    budget: 950000,
    looking_for: '3-bed detached in Brampton (Mount Pleasant)',
    status: 'contacted',
    submission_count: 2,
    notes: [
      {
        text: 'Resubmitted via instagram',
        created_at: '2026-11-30T14:20:00.000Z',
        type: 'system',
      },
      {
        text: 'Spoke with Maya — pre-approved up to $975k, wants Saturday afternoon showings.',
        created_at: '2026-11-30T15:05:00.000Z',
        type: 'agent',
      },
    ],
    created_at: '2026-11-30T10:15:00.000Z',
    updated_at: '2026-11-30T15:05:00.000Z',
  },
  {
    id: 'a1b2c3d4-2222-4000-8000-000000000002',
    name: 'Liam Chen',
    phone: '+16475550144',
    email: 'liam.chen@example.com',
    source: 'referral',
    budget: 780000,
    looking_for: '2-bed condo near Square One, Mississauga',
    status: 'qualified',
    submission_count: 1,
    notes: [
      {
        text: 'Referred by past client (David K.). Ready to offer within 30 days.',
        created_at: '2026-11-29T18:30:00.000Z',
        type: 'agent',
      },
    ],
    created_at: '2026-11-29T16:00:00.000Z',
    updated_at: '2026-11-29T18:30:00.000Z',
  },
  {
    id: 'a1b2c3d4-3333-4000-8000-000000000003',
    name: 'Sofia Rodriguez',
    phone: '+19055550178',
    email: null,
    source: 'instagram',
    budget: 1150000,
    looking_for: 'Freehold townhouse in Vaughan, finished basement',
    status: 'new',
    submission_count: 1,
    notes: [],
    created_at: '2026-12-01T08:45:00.000Z',
    updated_at: '2026-12-01T08:45:00.000Z',
  },
  {
    id: 'a1b2c3d4-4444-4000-8000-000000000004',
    name: 'Marcus Vance',
    phone: '+14165550133',
    email: 'mvance@example.com',
    source: 'facebook',
    budget: 1320000,
    looking_for: '4-bed semi-detached in Oakville (Glen Abbey)',
    status: 'closed_won',
    submission_count: 1,
    notes: [
      {
        text: 'Firm offer accepted at $1.29M. Closing Jan 15.',
        created_at: '2026-11-28T19:10:00.000Z',
        type: 'agent',
      },
    ],
    created_at: '2026-11-20T11:00:00.000Z',
    updated_at: '2026-11-28T19:10:00.000Z',
  },
  {
    id: 'a1b2c3d4-5555-4000-8000-000000000005',
    name: 'Priya Nair',
    phone: '+16475550181',
    email: 'priya.nair@example.com',
    source: 'phone',
    budget: 650000,
    looking_for: '1+1 condo in Markham for investment',
    status: 'closed_lost',
    submission_count: 1,
    notes: [
      {
        text: 'Decided to pause search until spring rate announcement.',
        created_at: '2026-11-25T13:00:00.000Z',
        type: 'agent',
      },
    ],
    created_at: '2026-11-22T09:20:00.000Z',
    updated_at: '2026-11-25T13:00:00.000Z',
  },
];

const NEXT_STATUSES: Record<LeadStatus, LeadStatus[]> = {
  new: ['contacted', 'qualified', 'closed_lost'],
  contacted: ['qualified', 'closed_lost'],
  qualified: ['closed_won', 'closed_lost'],
  closed_lost: ['contacted'],
  closed_won: [],
};

const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  closed_won: 'Closed Won',
  closed_lost: 'Closed Lost',
};

function statusStyle(status: LeadStatus): React.CSSProperties {
  const map: Record<LeadStatus, { bg: string; fg: string }> = {
    new: { bg: 'var(--status-new-bg)', fg: 'var(--status-new-fg)' },
    contacted: { bg: 'var(--status-contacted-bg)', fg: 'var(--status-contacted-fg)' },
    qualified: { bg: 'var(--status-qualified-bg)', fg: 'var(--status-qualified-fg)' },
    closed_won: { bg: 'var(--status-won-bg)', fg: 'var(--status-won-fg)' },
    closed_lost: { bg: 'var(--status-lost-bg)', fg: 'var(--status-lost-fg)' },
  };
  return {
    backgroundColor: map[status].bg,
    color: map[status].fg,
  };
}

function formatCad(budget: number | null): string {
  if (budget === null || budget === undefined) return '—';
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: 0,
  }).format(budget);
}

function formatPhoneDisplay(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return e164;
}

export default function LeadsConsole() {
  const [mode, setMode] = useState<'demo' | 'live'>('demo');
  const [apiKey, setApiKey] = useState(() =>
    typeof window !== 'undefined' ? sessionStorage.getItem('wng_api_key') ?? '' : ''
  );
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [leads, setLeads] = useState<Lead[]>(DEMO_LEADS);
  const [selectedId, setSelectedId] = useState<string>(DEMO_LEADS[0].id);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newLead, setNewLead] = useState({
    name: '',
    phone: '',
    email: '',
    source: 'website' as LeadSource,
    budget: '',
    looking_for: '',
  });

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${l.name} ${l.phone} ${l.looking_for ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, statusFilter, sourceFilter, search]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedId) ?? filteredLeads[0] ?? null,
    [leads, selectedId, filteredLeads]
  );

  async function loadLiveLeads(cursor?: string) {
    if (!apiKey.trim()) {
      setBanner({ type: 'err', text: 'Enter your x-api-key to load live Supabase leads.' });
      return;
    }
    sessionStorage.setItem('wng_api_key', apiKey.trim());
    setLoading(true);
    setBanner(null);
    try {
      const qs = new URLSearchParams({ limit: '20' });
      if (cursor) qs.set('cursor', cursor);
      const res = await fetch(`/api/leads?${qs.toString()}`, {
        headers: { 'x-api-key': apiKey.trim() },
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: json?.error?.message ?? 'Failed to fetch live leads.' });
        return;
      }
      setLeads((prev) => (cursor ? [...prev, ...json.data] : json.data));
      setNextCursor(json.pagination?.next_cursor ?? null);
      if (!cursor && json.data.length > 0) setSelectedId(json.data[0].id);
      setBanner({
        type: 'ok',
        text: cursor
          ? `Loaded ${json.data.length} more leads.`
          : `Loaded ${json.data.length} live leads from Supabase.`,
      });
    } catch {
      setBanner({ type: 'err', text: 'Network error while fetching live leads.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleStatusChange(nextStatus: LeadStatus) {
    if (!selectedLead) return;
    setBanner(null);

    if (mode === 'demo') {
      const now = new Date().toISOString();
      setLeads((prev) =>
        prev.map((l) =>
          l.id === selectedLead.id ? { ...l, status: nextStatus, updated_at: now } : l
        )
      );
      setBanner({ type: 'ok', text: `Updated ${selectedLead.name} to ${STATUS_LABEL[nextStatus]}.` });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: json?.error?.message ?? 'Status update failed.' });
        return;
      }
      setLeads((prev) => prev.map((l) => (l.id === selectedLead.id ? json.data : l)));
      setBanner({ type: 'ok', text: `Updated ${selectedLead.name} to ${STATUS_LABEL[nextStatus]}.` });
    } finally {
      setLoading(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLead || !noteInput.trim()) return;
    setBanner(null);

    if (mode === 'demo') {
      const now = new Date().toISOString();
      setLeads((prev) =>
        prev.map((l) =>
          l.id === selectedLead.id
            ? {
                ...l,
                notes: [...l.notes, { text: noteInput.trim(), created_at: now, type: 'agent' }],
                updated_at: now,
              }
            : l
        )
      );
      setNoteInput('');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/leads/${selectedLead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: json?.error?.message ?? 'Failed to add note.' });
        return;
      }
      setLeads((prev) => prev.map((l) => (l.id === selectedLead.id ? json.data : l)));
      setNoteInput('');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);

    if (mode === 'demo') {
      const digits = newLead.phone.replace(/\D/g, '');
      const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
      if (ten.length !== 10) {
        setBanner({ type: 'err', text: 'Enter a valid 10-digit Canadian phone number.' });
        return;
      }
      const normalized = `+1${ten}`;
      const existing = leads.find((l) => l.phone === normalized);
      const now = new Date().toISOString();

      if (existing) {
        setLeads((prev) =>
          prev.map((l) =>
            l.id === existing.id
              ? {
                  ...l,
                  submission_count: l.submission_count + 1,
                  budget: l.budget ?? (newLead.budget ? Number(newLead.budget) : null),
                  looking_for: l.looking_for ?? (newLead.looking_for || null),
                  notes: [
                    ...l.notes,
                    { text: `Resubmitted via ${newLead.source}`, created_at: now, type: 'system' },
                  ],
                  updated_at: now,
                }
              : l
          )
        );
        setSelectedId(existing.id);
        setShowNewModal(false);
        setBanner({
          type: 'ok',
          text: `Duplicate phone ${formatPhoneDisplay(normalized)} detected — merged into ${existing.name}.`,
        });
        return;
      }

      const created: Lead = {
        id: crypto.randomUUID(),
        name: newLead.name.trim(),
        phone: normalized,
        email: newLead.email.trim() || null,
        source: newLead.source,
        budget: newLead.budget ? Number(newLead.budget) : null,
        looking_for: newLead.looking_for.trim() || null,
        status: 'new',
        notes: [],
        submission_count: 1,
        created_at: now,
        updated_at: now,
      };
      setLeads((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setShowNewModal(false);
      setNewLead({ name: '', phone: '', email: '', source: 'website', budget: '', looking_for: '' });
      setBanner({ type: 'ok', text: `Created lead ${created.name} (${formatPhoneDisplay(normalized)}).` });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
        body: JSON.stringify({
          name: newLead.name,
          phone: newLead.phone,
          email: newLead.email || undefined,
          source: newLead.source,
          budget: newLead.budget ? Number(newLead.budget) : undefined,
          looking_for: newLead.looking_for || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: json?.error?.message ?? 'Failed to create lead.' });
        return;
      }
      setLeads((prev) => {
        const exists = prev.some((l) => l.id === json.data.id);
        return exists
          ? prev.map((l) => (l.id === json.data.id ? json.data : l))
          : [json.data, ...prev];
      });
      setSelectedId(json.data.id);
      setShowNewModal(false);
      setNewLead({ name: '', phone: '', email: '', source: 'website', budget: '', looking_for: '' });
      setBanner({
        type: 'ok',
        text: json.meta?.duplicate
          ? `Merged duplicate submission into ${json.data.name} (×${json.meta.submission_count}).`
          : `Created ${json.data.name} (${formatPhoneDisplay(json.data.phone)}).`,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Bar */}
      <header
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-hairline)',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <h1 style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>
            GTA Leads
          </h1>
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Real Estate Intake &amp; Triage
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: 'var(--bg-subtle)',
              padding: 3,
              borderRadius: 8,
              border: '1px solid var(--border-hairline)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('demo');
                setLeads(DEMO_LEADS);
                setSelectedId(DEMO_LEADS[0].id);
                setBanner(null);
              }}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 500,
                backgroundColor: mode === 'demo' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'demo' ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              Demo Data
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('live');
                setBanner(null);
              }}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: mode === 'live' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'live' ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              <Database size={13} strokeWidth={1.5} />
              Live API
            </button>
          </div>

          {mode === 'live' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <KeyRound
                  size={14}
                  strokeWidth={1.5}
                  style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }}
                />
                <input
                  type="password"
                  placeholder="x-api-key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  style={{
                    padding: '6px 10px 6px 30px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                    backgroundColor: 'var(--bg-surface)',
                    width: 210,
                    fontSize: 13,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => loadLiveLeads()}
                disabled={loading}
                style={{
                  padding: '6px 12px',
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
                Sync
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: 'none',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            <Plus size={14} strokeWidth={1.75} />
            New Lead
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {banner && (
        <div
          style={{
            padding: '8px 24px',
            fontSize: 13,
            backgroundColor: banner.type === 'ok' ? 'var(--accent-tint)' : 'var(--danger-bg)',
            color: banner.type === 'ok' ? 'var(--accent)' : 'var(--danger-fg)',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={14} strokeWidth={1.5} />
            {banner.text}
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div
        style={{
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          borderBottom: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
          <Search
            size={14}
            strokeWidth={1.5}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            placeholder="Search name, phone, or area..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '6px 10px 6px 32px',
              borderRadius: 6,
              border: '1px solid var(--border-strong)',
              backgroundColor: 'var(--bg-surface)',
            }}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--border-strong)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <option value="all">All statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="qualified">Qualified</option>
          <option value="closed_won">Closed Won</option>
          <option value="closed_lost">Closed Lost</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--border-strong)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <option value="all">All sources</option>
          <option value="website">Website</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
          <option value="phone">Phone</option>
          <option value="referral">Referral</option>
        </select>

        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 13 }}>
          {filteredLeads.length} {filteredLeads.length === 1 ? 'lead' : 'leads'}
        </span>
      </div>

      {/* Main Split Workspace */}
      <main
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.5fr) minmax(320px, 1fr)',
          alignItems: 'start',
        }}
      >
        {/* Leads Table */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRight: '1px solid var(--border-hairline)',
            minHeight: 'calc(100vh - 110px)',
            overflowX: 'auto',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                  fontSize: 12,
                  fontWeight: 500,
                }}
              >
                <th style={{ padding: '10px 16px' }}>Lead</th>
                <th style={{ padding: '10px 12px' }}>Phone</th>
                <th style={{ padding: '10px 12px' }}>Source</th>
                <th style={{ padding: '10px 12px' }}>Looking For</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Budget</th>
                <th style={{ padding: '10px 16px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((lead) => {
                const isSelected = selectedLead?.id === lead.id;
                return (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedId(lead.id)}
                    style={{
                      cursor: 'pointer',
                      borderBottom: '1px solid var(--border-hairline)',
                      backgroundColor: isSelected ? 'var(--bg-selected)' : 'transparent',
                    }}
                  >
                    <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{lead.name}</span>
                        {lead.submission_count > 1 && (
                          <span
                            className="mono"
                            title={`Submitted ${lead.submission_count} times`}
                            style={{
                              fontSize: 11,
                              padding: '1px 6px',
                              borderRadius: 999,
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-hairline)',
                            }}
                          >
                            ×{lead.submission_count}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="mono" style={{ padding: '12px 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                      {formatPhoneDisplay(lead.phone)}
                    </td>
                    <td style={{ padding: '12px 12px', textTransform: 'capitalize', color: 'var(--text-secondary)' }}>
                      {lead.source}
                    </td>
                    <td
                      style={{
                        padding: '12px 12px',
                        color: 'var(--text-secondary)',
                        maxWidth: 240,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {lead.looking_for ?? '—'}
                    </td>
                    <td className="mono" style={{ padding: '12px 12px', textAlign: 'right', fontWeight: 500 }}>
                      {formatCad(lead.budget)}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        style={{
                          ...statusStyle(lead.status),
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        {STATUS_LABEL[lead.status]}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredLeads.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No leads match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {mode === 'live' && nextCursor && (
            <div style={{ padding: 16, textAlign: 'center', borderTop: '1px solid var(--border-hairline)' }}>
              <button
                type="button"
                disabled={loading}
                onClick={() => loadLiveLeads(nextCursor)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  border: '1px solid var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                Load more
              </button>
            </div>
          )}
        </section>

        {/* Inspector Drawer */}
        <aside style={{ padding: 24 }}>
          {selectedLead ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>
                    {selectedLead.name}
                  </h2>
                  <p className="mono" style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2 }}>
                    {formatPhoneDisplay(selectedLead.phone)}
                  </p>
                </div>
                <span
                  style={{
                    ...statusStyle(selectedLead.status),
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                >
                  {STATUS_LABEL[selectedLead.status]}
                </span>
              </div>

              <dl
                style={{
                  display: 'grid',
                  gridTemplateColumns: '110px 1fr',
                  rowGap: 8,
                  columnGap: 12,
                  padding: 16,
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                <dt style={{ color: 'var(--text-muted)' }}>Source</dt>
                <dd style={{ textTransform: 'capitalize' }}>{selectedLead.source}</dd>
                <dt style={{ color: 'var(--text-muted)' }}>Email</dt>
                <dd>{selectedLead.email ?? '—'}</dd>
                <dt style={{ color: 'var(--text-muted)' }}>Budget</dt>
                <dd className="mono">{formatCad(selectedLead.budget)}</dd>
                <dt style={{ color: 'var(--text-muted)' }}>Looking for</dt>
                <dd>{selectedLead.looking_for ?? '—'}</dd>
                <dt style={{ color: 'var(--text-muted)' }}>Submissions</dt>
                <dd className="mono">{selectedLead.submission_count}</dd>
              </dl>

              {/* Status Transitions */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Move Status
                </div>
                {NEXT_STATUSES[selectedLead.status].length > 0 ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {NEXT_STATUSES[selectedLead.status].map((next) => (
                      <button
                        key={next}
                        type="button"
                        disabled={loading}
                        onClick={() => handleStatusChange(next)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 6,
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'var(--bg-surface)',
                          cursor: 'pointer',
                          fontSize: 13,
                          fontWeight: 500,
                        }}
                      >
                        → {STATUS_LABEL[next]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Closed Won is a terminal status.
                  </p>
                )}
              </div>

              {/* Notes Timeline */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Activity &amp; Notes ({selectedLead.notes.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                  {selectedLead.notes.map((n, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        backgroundColor:
                          n.type === 'system' ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ color: 'var(--text-primary)' }}>{n.text}</div>
                      <div
                        className="mono"
                        style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}
                      >
                        {n.type === 'system' ? 'System' : 'Agent'} ·{' '}
                        {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                  {selectedLead.notes.length === 0 && (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No notes yet.</p>
                  )}
                </div>

                <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    placeholder="Add agent note..."
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={loading || !noteInput.trim()}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: 'none',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 500,
                    }}
                  >
                    <Send size={13} strokeWidth={1.5} />
                    Save
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>Select a lead to inspect details.</p>
          )}
        </aside>
      </main>

      {/* New Lead Modal */}
      {showNewModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(17, 24, 39, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 440,
              backgroundColor: 'var(--bg-surface)',
              borderRadius: 12,
              border: '1px solid var(--border-hairline)',
              padding: 24,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Submit Lead</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateLead} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                required
                placeholder="Full name *"
                value={newLead.name}
                onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
              />
              <input
                required
                placeholder="Canadian phone * e.g. (416) 555-0192"
                value={newLead.phone}
                onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={newLead.email}
                onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <select
                  value={newLead.source}
                  onChange={(e) => setNewLead({ ...newLead, source: e.target.value as LeadSource })}
                  style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
                >
                  <option value="website">Website</option>
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="phone">Phone</option>
                  <option value="referral">Referral</option>
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder="Budget CAD"
                  value={newLead.budget}
                  onChange={(e) => setNewLead({ ...newLead, budget: e.target.value })}
                  style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
                />
              </div>
              <input
                placeholder="Looking for (e.g. 3-bed detached in Brampton)"
                value={newLead.looking_for}
                onChange={(e) => setNewLead({ ...newLead, looking_for: e.target.value })}
                style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
              />
              <button
                type="submit"
                disabled={loading}
                style={{
                  marginTop: 4,
                  padding: '9px 14px',
                  borderRadius: 6,
                  border: 'none',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Submit Lead
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
