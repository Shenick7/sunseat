# SunSeat — A Shenick Jain Product

SunSeat is a 100% free, client-side Window-Seat Sun & View Picker for Indian Trains, Buses & Flights.

It tells travellers which window seat — Left or Right — to book for shade, sunrise, sunset, or a potential scenic view. Solar, route, and seat calculations run in the browser. Optional weather uses the free Open-Meteo API with no key; if weather is unavailable, SunSeat stays in astronomical mode.

## What it does

- Train, bus, and flight modes, with Left/Right (and Flight A/F) window calls
- Popular Indian corridors for a one-tap first result
- Max shade versus sunrise/sunset view priority
- Daylight, nighttime, and direct-sunlight durations reported separately
- Curated corridor geometry with a route source and confidence label
- Visual seat maps for Indian train, bus, and flight layouts, plus a family seat planner
- Best departure comparison, delay recalculation, independent return trips, and multi-leg planning
- Weather-aware context from Open-Meteo, clearly separated from astronomical sun geometry
- Validated scenic corridors, photography windows, Comfort Score, and an optional sun compass
- Light/dark theme, English / हिन्दी / தமிழ், and an offline-first PWA shell
- Share card PNG, Web Share, WhatsApp summary, and a URL that restores the exact trip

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

The production build is a static Vite app in `dist`. `vercel.json` rewrites unknown paths to `index.html` and sets security headers.

SunSeat — A Shenick Jain Product • Free forever
