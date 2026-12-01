# GTA Showing Day Planner

A mobile-first web app built with **Next.js (App Router + TypeScript)**, **Open-Meteo**, and **Supabase** to help Greater Toronto Area realtors pick the best days and times for open houses and property showings, save team showings, and get automatic alerts when a booked slot's forecast turns bad.

---

## 1. Local Setup & Running Tests

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the SQL migration in your Supabase SQL Editor:
   - Execute [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) to create `weather_cache` and `saved_showings` (with RLS enabled).
3. Configure environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never exposed to the browser).
4. Start the app:
   ```bash
   npm run dev
   ```
5. Run automated tests:
   ```bash
   npm test
   ```
   Runs Vitest suites covering slot recommendation scoring, Toronto wall-clock timezone & past-slot logic, and Supabase weather cache behavior (`tests/`).

---

## 2. Recommendation Rules (Good vs. Bad Showing Slots)

Daytime windows (`10 AM–12 PM`, `12–2 PM`, `2–4 PM`, `4–6 PM` Toronto time) are scored **0–100** (`good` ≥ 70, `fair` 45–69, `poor` < 45) based on what actually impacts a GTA property showing:

- **Precipitation & Icy Walkways:** Rain/snow (`≥40%` or `≥0.3 mm`) reduces turnout and tracks mud indoors; freezing rain or thunderstorms cap the slot as `poor`.
- **Wind & Gusts:** Gusts `≥32 km/h` (and especially `≥45 km/h`) knock down open-house A-frame signs and hurt outdoor curb appeal.
- **Temperature Comfort:** Extreme cold (`< 0°C` / `≤ -10°C`) or extreme heat (`> 32°C`) penalize buyer comfort.
- **Daylight vs. Sunset:** Uses Open-Meteo `daily.sunset` so winter `4–6 PM` slots (when sunset in Toronto is ~4:40 PM) are penalized with a clear reason (`Dusk at 4:42 PM`) instead of falsely recommending dark showings.
- **Actionable Today Filter:** Slots that have already passed (or have ≤ 30 min left) in `America/Toronto` are marked `Past` and excluded from top recommendations.

---

## 3. Caching Strategy & Open-Meteo Usage

- All weather requests go through `/api/weather?city=...` on the server (never directly from the browser).
- `getWeatherForCity` checks `public.weather_cache` in Supabase first using a **45-minute TTL** (`WEATHER_CACHE_TTL_MS`).
- Because Open-Meteo forecasts update hourly, page loads and city switches within 45 minutes are served directly from Supabase without calling Open-Meteo.
- **Graceful Degradation:** If Open-Meteo times out (6s limit) or fails and a stale cache exists, the API returns the stale cache with `cache.stale: true` and displays a clear timestamp notice. If `/api/weather` is unreachable or uncached + down, the UI shows a non-technical error card with **Try again**, while **Saved Showings** continue working independently.

---

## 4. Saved Showings & Forecast Drift Detection

When an agent saves a showing (`property_address`, `city`, `date`, `time_slot`, `agent_name`), the server snapshots `booked_score`, `booked_rating`, `booked_summary`, and `booked_precip_prob`. Whenever upcoming showings are loaded, each showing is compared against the latest forecast for that slot and flagged with **`Forecast turned bad`** if the rating drops to `poor`, score drops by ≥ 20 points, or rain/snow probability spikes ≥ 40% into wet territory.

---

## 5. Assumptions, What I Skipped & AI Notes

- **Assumptions:** Hard-coded coordinates for 8 GTA cities (the 6 required + Markham & Richmond Hill); no user auth per brief ("No login is required").
- **What I'd add next:** Multi-agent filtering, SMS/email push alerts when a saved showing turns bad, and recurring open-house templates.
- **AI Tooling Notes:** Used AI coding assistance (Antigravity / Gemini) to scaffold routes, UI, and tests. Things I caught and fixed:
  1. **Timezone bug:** Default `new Date(iso)` parsing shifts hourly timestamps depending on server/browser timezone; replaced with explicit `timezone=America/Toronto` Open-Meteo queries and `Intl.DateTimeFormat` Toronto wall-clock helpers.
  2. **Winter sunset blind spot:** Initial scorer didn't check `daily.sunset`, which would recommend `4–6 PM` in December after dark; added `sunset` daylight scoring.
