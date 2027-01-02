# SunSeat — A Shenick Jain Product

SunSeat is a 100% free, client-side Window-Seat Sun & View Picker for Indian Trains, Buses & Flights.

It tells travellers which window seat — Left or Right — to book for shade, sunrise, sunset, or a potential scenic view. Solar, route, and seat calculations run in the browser. Optional weather uses the free Open-Meteo API with no key; if weather is unavailable, SunSeat stays in astronomical mode. When a route uses a covered Indian airport, SunSeat may also show the current NOAA AviationWeather METAR observation from the public India Intel feed. That hint is the latest airport observation, not a forecast for the flight, and it stays hidden if the airport is uncovered or the feed fails.

## What it does

- Train, bus, and flight modes, with Left/Right (and Flight A/F) window calls
- Popular Indian corridors for a one-tap first result
- Max shade versus sunrise/sunset view priority
- Daylight, nighttime, and direct-sunlight durations reported separately
- Curated corridor geometry with a route source and confidence label
- Visual seat maps for Indian train, bus, and flight layouts, plus a family seat planner
- Best departure comparison, delay recalculation, independent return trips, and multi-leg planning
- Weather-aware context from Open-Meteo, clearly separated from astronomical sun geometry
- Optional current METAR hint for covered Indian departure/arrival airports (NOAA AviationWeather, not a flight-time forecast)
- Golden-hour moments: sunrise, sunset, and golden-hour timeline with window side, calendar reminders, and a shareable summary
- Validated scenic corridors, photography windows, Comfort Score, and an optional sun compass
- Light/dark theme, English / हिन्दी / தமிழ், and an offline-first PWA shell
- Share card PNG, Web Share, WhatsApp summary, and a URL that restores the exact trip

## Train database (real data)

Search covers **7,058 real train numbers** — no invented trains or times:

- **3,486 numbers** from Indian Railways *Trains at a Glance 2026* (official
  Railway Board timetable, effective 2026; main halts, running days, classes),
  via the parsed `tag2026` dataset in
  [shubhamyadav8901/railways-mcp](https://github.com/shubhamyadav8901/railways-mcp)
  (Apache-2.0). Departure/arrival/duration auto-fill from this source. Pick your boarding
  and alighting stops from the real route — shade is then calculated for
  that segment only, with its own departure time, duration and boarding date.
- **3,572 more numbers** from the archived [datameet/railways](https://github.com/datameet/railways)
  dataset (~2016, CC0), labelled "archived 2016" in the app: route reference
  only, times are never auto-filled from it.

Indian Railways publishes no free complete current timetable for every
suburban/passenger service, so some numbers will not be found — the app says
so and lets you enter stations/time manually. Always confirm on NTES/IRCTC.

Rebuild the database with `python3 scripts/update-trains.py`
(writes `public/data/trains-index.json`, `trains-<digit>.json` search chunks
and `trains-routes-<prefix>.json` route chunks; loaded on demand by the app,
not part of the JS bundle). Timetable name variants (e.g. Vasco-de-Gama,
Kolhapur) and a few newer terminals missing from the sources (SMVB, NHLN,
GODA — coordinates checked against Wikipedia/OpenStreetMap) are resolved in
`src/lib/trains.ts`; trains whose endpoint still has no coordinates open the
boarding/alighting picker for the stops that do.

## Scripts

```bash
npm install
npm run dev
npm test
npm run test:e2e
npm run typecheck
npm run lint
npm run build
```

## Deploy

The production build is a static Vite app in `dist`. `npm run build` also writes `dist/golden-hour/index.html` with its own title, description, and Open Graph tags. Cloudflare Pages is the host; `public/_headers` sets CSP. `vercel.json` is unused leftover and is not part of the Cloudflare deploy.

SunSeat — A Shenick Jain Product • Free forever
