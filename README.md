# SunSeat — A Shenick Jain Product

SunSeat is a 100% free, zero-API, client-side Window-Seat Sun & View Picker for Indian Trains, Buses & Flights.

It tells travellers which window seat — Left or Right — to book for shade, sunrise, or sunset views. Everything runs in the browser: no login, no paid API, and no server-side trip lookup. City, station, and airport search uses a bundled dataset. Sun elevation and azimuth use NOAA solar-position equations, sampled along a great-circle or corridor path.

## What it does

- Train, bus, and flight modes, with Left/Right (and Flight A/F) window calls
- Popular Indian corridors for a one-tap first result
- Max shade versus sunrise/sunset view priority
- Daylight, nighttime, and direct-sunlight durations reported separately
- Curated corridor geometry with a route source and confidence label
- Visual seat maps for Indian train, bus, and flight layouts, plus a family seat planner
- Best departure comparison, delay recalculation, independent return trips, and multi-leg planning
- Animated top-down cabin view and a journey timeline scrubber
- Share card PNG, Web Share, and a WhatsApp-ready text summary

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

The production build is a static Vite app in `dist`. `vercel.json` rewrites unknown paths to `index.html` so the SPA can be hosted on Vercel.

SunSeat — A Shenick Jain Product • Free forever
