# Real Estate Leads API

A REST API built with **Next.js (App Router + TypeScript)**, **Supabase (PostgreSQL)**, and **Zod** for a Greater Toronto Area (GTA) real estate team to centralize incoming leads from `website`, `instagram`, `facebook`, `phone`, and `referral` channels.

---

## 1. Local Setup & Running Tests

### Prerequisites
- Node.js 20+
- A free [Supabase](https://supabase.com) project

### Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the database migration in your Supabase SQL Editor:
   - Copy and execute [`supabase/migrations/001_create_leads.sql`](supabase/migrations/001_create_leads.sql).
3. Configure environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `API_KEY`.
4. Start the development server:
   ```bash
   npm run dev
   ```

### Running Tests
```bash
npm test
```
Runs the Vitest suite (`tests/phone.test.ts`, `tests/status.test.ts`, `tests/leads-api.test.ts`) using an in-memory `LeadsRepository` implementation so tests run fast and deterministically without mutating your database.

---

## 2. Authentication

All `/api/leads*` endpoints require an `x-api-key` header matching `API_KEY`. Requests without a valid key receive `401 Unauthorized`.

(`GET /api/health` is unauthenticated for uptime checks.)

---

## 3. Endpoints & Examples

### `POST /api/leads` — Create or Merge a Lead
**Request:**
```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "name": "Maya Patel",
    "phone": "(416) 555-0192",
    "email": "maya@example.com",
    "source": "website",
    "budget": 950000,
    "looking_for": "3-bed detached in Brampton"
  }'
```
**Response (`201 Created` for new, `200 OK` when merged duplicate):**
```json
{
  "data": {
    "id": "b6d9f3a2-7c4e-4b22-9f1a-0d2c3e4f5a6b",
    "name": "Maya Patel",
    "phone": "+14165550192",
    "email": "maya@example.com",
    "source": "website",
    "budget": 950000,
    "looking_for": "3-bed detached in Brampton",
    "status": "new",
    "notes": [],
    "submission_count": 1,
    "created_at": "2026-11-30T12:00:00.000Z",
    "updated_at": "2026-11-30T12:00:00.000Z"
  },
  "meta": {
    "duplicate": false,
    "submission_count": 1
  }
}
```

### `GET /api/leads` — List Leads (Filtered + Cursor Paginated)
**Request:**
```bash
curl "http://localhost:3000/api/leads?status=new&source=website&limit=20" \
  -H "x-api-key: YOUR_API_KEY"
```
**Response (`200 OK`):**
```json
{
  "data": [ /* Lead objects */ ],
  "pagination": {
    "limit": 20,
    "next_cursor": "eyJjcmVhdGVkX2F0IjoiMjAyNi0xMS0zMFQxMjowMDowMC4wMDBaIiwiaWQiOiIuLi4ifQ",
    "has_more": true
  }
}
```

### `GET /api/leads/:id` — Get a Single Lead
```bash
curl http://localhost:3000/api/leads/b6d9f3a2-7c4e-4b22-9f1a-0d2c3e4f5a6b \
  -H "x-api-key: YOUR_API_KEY"
```

### `PATCH /api/leads/:id` — Update Status and/or Add Note
**Request:**
```bash
curl -X PATCH http://localhost:3000/api/leads/b6d9f3a2-7c4e-4b22-9f1a-0d2c3e4f5a6b \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "status": "contacted",
    "note": "Called Maya, booked viewing for Saturday 2pm"
  }'
```
**Response (`200 OK`):** Returns the updated `Lead` object with the new status and timestamped note appended.

---

## 4. Assumptions & Design Decisions

- **Duplicates (`phone` normalization + upsert):** Leads arrive from forms and ads with inconsistent Canadian phone formats (`(416) 555-0192`, `1-416-555-0192`, `+1 416.555.0192`). All phones are validated against NANP rules and normalized to E.164 (`+1XXXXXXXXXX`) with a `UNIQUE` DB constraint. If the same phone is submitted again, we **merge** instead of creating a duplicate row or failing: `submission_count` increments, missing optional fields (`email`, `budget`, `looking_for`) are backfilled without overwriting existing values, a system note (`Resubmitted via <source>`) is appended, and `200 OK` (`meta.duplicate: true`) is returned.
- **Status State Machine:** Enforced transitions prevent nonsensical jumps (like `new` → `closed_won`):
  - `new` → `contacted`, `qualified`, `closed_lost`
  - `contacted` → `qualified`, `closed_lost`
  - `qualified` → `closed_won`, `closed_lost`
  - `closed_lost` → `contacted` (allows re-engaging a past lead)
  - `closed_won` → *(terminal)*
  - Invalid transitions return `422 Unprocessable Entity` with `allowed_transitions`.
- **Errors:** Consistent JSON envelope `{ "error": { "code": "...", "message": "...", "details": ... } }` with `400` (bad JSON, validation, invalid UUID/cursor), `401` (timing-safe API key check), `404` (missing lead), `422` (invalid status transition), and `500` (unexpected server error).
- **Pagination at Scale:** `GET /api/leads` defaults to `limit=20` (capped at `100`) and uses **keyset (cursor) pagination** over `(created_at DESC, id DESC)` backed by a composite index, avoiding slow `OFFSET` scans and skipped/duplicate rows as new leads arrive.

---

## 5. What I Skipped / Would Do Next

- **Multi-tenant / per-agent API keys & assignment:** Currently uses a single shared `API_KEY` and no `assigned_agent_id`; next step would be hashed per-integration keys in a `clients` table + agent ownership.
- **Rate limiting & webhook signatures:** Add Upstash/Vercel rate limiting on `POST /api/leads` and HMAC signature verification for ad-platform webhooks.
- **Full-text search & live integration tests:** Add `pg_trgm` search across `name`/`looking_for` and an optional CI test job against an ephemeral Supabase branch.

---

## 6. AI Tooling Notes

Used AI coding assistance (Antigravity / Gemini) to scaffold boilerplate, draft Zod schemas, and generate test cases. Key things I caught and changed:
1. **Phone validation:** The initial AI regex only checked for 10 digits, which would accept invalid NANP numbers like `000-000-0000` or `416-155-0192` (exchange starting with `1`) and miss `1-416-...` vs `+1...` normalization. I replaced it with explicit NANP area/exchange rules and placeholder rejection.
2. **Next.js 16 `route.ts` export rules & async `params`:** Kept handler factories in `src/lib/handlers.ts` (instead of exporting test helpers from `route.ts`, which fails `next build`) and awaited `context.params` in `[id]/route.ts`.
3. **Pagination:** Chose keyset cursor pagination (`created_at, id`) instead of `OFFSET` pagination so listing stays O(1) at thousands of leads.
