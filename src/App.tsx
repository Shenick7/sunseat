import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AirportConditionsHint } from "./components/AirportConditionsHint";
import { CabinView } from "./components/CabinView";
import { ComfortScore } from "./components/ComfortScore";
import { GoldenHourPanel } from "./components/GoldenHourPanel";
import { MoreFreeTools } from "./components/MoreFreeTools";
import { PlaceField } from "./components/PlaceField";
import { WeatherPanel } from "./components/WeatherPanel";
import { POPULAR_CORRIDORS } from "./lib/corridors";
import {
  analyzeJourney,
  estimateDurationMin,
  routeDistanceKm,
  sampleAt,
  summaryText,
  type JourneyResult,
} from "./lib/journey";
import { applyLocale, LOCALES, type Locale } from "./lib/locale";
import { getPlace, PLACES } from "./lib/places";
import { pageFromPath, pathForPage, type AppPage } from "./lib/page";
import { downloadBlob, renderShareCard } from "./lib/shareCard";
import { parseShareParams, shareUrlFromState, writeShareParams } from "./lib/shareUrl";
import {
  isFavourite,
  loadFavouriteRoutes,
  loadRecentRoutes,
  rememberRoute,
  toggleFavourite,
  type SavedRoute,
} from "./lib/storage";
import { applyTheme, readThemePreference, writeThemePreference, type ThemePreference } from "./lib/theme";
import {
  daysLabel,
  isUnknownTrainNumber,
  knownTrainCount,
  loadTrainDb,
  loadTrainRoute,
  resolvePlace,
  resolveTrainEndpoint,
  runsOn,
  searchTrains,
  stationPlace,
  stationPlaceById,
  trainDbLoaded,
  trainSegmentTiming,
  trainDisplayName,
  trainStopPlace,
  type TrainRecord,
  type TrainStop,
} from "./lib/trains";
import {
  addDaysIso,
  formatClock,
  formatDateLabel,
  formatDuration,
  isoDateInZone,
  parseIsoDate,
  zonedParts,
  zonedTimeToUtc,
} from "./lib/time";
import { loadAirportConditions, type AirportConditionsHint as AirportHint } from "./lib/metar";
import { loadJourneyWeather, summariseJourneyWeather, type WeatherState } from "./lib/weather";
import type { Place, Priority, TravelMode, Waypoint } from "./lib/types";
import { I18nProvider, useI18n } from "./i18n/I18nContext";
import { localizedVerdict, type MessageKey } from "./i18n";
import { defaultLayoutId, layoutsForMode } from "./lib/seats";

const SeatMap = lazy(async () => {
  const mod = await import("./components/SeatMap");
  return { default: mod.SeatMap };
});
const PlannerPanel = lazy(async () => {
  const mod = await import("./components/PlannerPanel");
  return { default: mod.PlannerPanel };
});
const ScenicPanel = lazy(async () => {
  const mod = await import("./components/ScenicPanel");
  return { default: mod.ScenicPanel };
});
const SunCompass = lazy(async () => {
  const mod = await import("./components/SunCompass");
  return { default: mod.SunCompass };
});

const MODES: { id: TravelMode; label: MessageKey }[] = [
  { id: "train", label: "modeTrain" },
  { id: "bus", label: "modeBus" },
  { id: "flight", label: "modeFlight" },
];

const CORRIDOR_TITLES: Record<string, MessageKey> = {
  "maa-blr-train": "corridorChennaiBlr",
  "bom-pune-bus": "corridorMumbaiPune",
  "bom-goa-train": "corridorMumbaiGoa",
  "maa-tpty-bus": "corridorChennaiTirupati",
  "del-jai-train": "corridorDelhiJaipur",
  "blr-hyd-bus": "corridorBlrHyd",
  "del-bom-flight": "corridorDelhiMumbai",
  "maa-dxb-flight": "corridorChennaiDubai",
};

type ResultTab = "verdict" | "seats" | "scenic" | "compass" | "tools";

function adaptPlace(place: Place, mode: TravelMode): Place | null {
  if (place.modes.includes(mode)) return place;
  const sameCity = PLACES.filter((item) => item.corridorKey === place.corridorKey && item.modes.includes(mode));
  const preferred =
    mode === "flight"
      ? sameCity.find((item) => item.kind === "airport")
      : mode === "train"
        ? sameCity.find((item) => item.kind === "station")
        : sameCity.find((item) => item.kind === "city");
  return preferred ?? sameCity[0] ?? null;
}

const MIN_DURATION_MIN = 15;
const MAX_DURATION_MIN = 4320;
const PLAYBACK_MS = 12000;

function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return MIN_DURATION_MIN;
  return Math.min(MAX_DURATION_MIN, Math.max(MIN_DURATION_MIN, value));
}

function sensibleDeparture(timeZone: string): { date: string; time: string } {
  const now = new Date();
  const parts = zonedParts(now, timeZone);
  const date = isoDateInZone(now, timeZone);
  const minutes = parts.hour * 60 + parts.minute;
  if (minutes < 6 * 60) return { date, time: "08:00" };
  if (minutes >= 17 * 60 + 30) return { date: addDaysIso(date, 1), time: "08:00" };
  const rounded = Math.ceil((minutes + 1) / 15) * 15;
  const hour = Math.floor(rounded / 60);
  const minute = rounded % 60;
  if (hour > 17 || (hour === 17 && minute >= 30)) return { date: addDaysIso(date, 1), time: "08:00" };
  return { date, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
}

function restoredTrip() {
  if (typeof window === "undefined") return null;
  return parseShareParams(window.location.search);
}

export default function App() {
  return (
    <I18nProvider>
      <SunSeatApp />
    </I18nProvider>
  );
}

function SunSeatApp() {
  const { t, locale, setLocale } = useI18n();
  const shared = restoredTrip();
  const initialOrigin = shared?.originId ? (resolvePlace(shared.originId) ?? null) : getPlace("station-mas")!;
  const initialDest = shared?.destId ? (resolvePlace(shared.destId) ?? null) : getPlace("station-sbc")!;
  const initialMode = shared?.mode ?? "train";
  const initialSchedule = sensibleDeparture(initialOrigin?.tz ?? "Asia/Kolkata");
  const initialDistance = initialOrigin && initialDest ? routeDistanceKm(initialOrigin, initialDest, initialMode) : 0;

  const [page, setPage] = useState<AppPage>(() =>
    typeof window === "undefined" ? "home" : pageFromPath(window.location.pathname),
  );
  const [mode, setMode] = useState<TravelMode>(initialMode);
  const [origin, setOrigin] = useState<Place | null>(initialOrigin);
  const [destination, setDestination] = useState<Place | null>(initialDest);
  const [date, setDate] = useState(shared?.date ?? initialSchedule.date);
  const [time, setTime] = useState(shared?.time ?? initialSchedule.time);
  const [durationMin, setDurationMin] = useState(shared?.durationMin ?? estimateDurationMin(initialDistance, initialMode));
  const [durationEdited, setDurationEdited] = useState(Boolean(shared?.durationMin));
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  // Minutes last auto-filled from the official timetable, to label them honestly.
  const [timetableDuration, setTimetableDuration] = useState<number | null>(null);
  const [priority, setPriority] = useState<Priority>(shared?.priority ?? "shade");
  const [layoutIdRaw, setLayoutId] = useState(shared?.layoutId || defaultLayoutId(initialMode));
  // A preset or saved route can switch mode without resetting the layout;
  // never share or show a train coach layout on a bus or flight.
  const layoutId = layoutsForMode(mode).some((item) => item.id === layoutIdRaw) ? layoutIdRaw : defaultLayoutId(mode);
  const [scrub, setScrub] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [tab, setTab] = useState<ResultTab>("verdict");
  const [serviceQuery, setServiceQuery] = useState("");
  const [trainApplyError, setTrainApplyError] = useState("");
  const pendingShare = useRef(shared);
  const [trainDbReady, setTrainDbReady] = useState(trainDbLoaded());
  const [trainDbFailed, setTrainDbFailed] = useState(false);
  // The train DB is ~1.9 MB raw; load it only when the user reaches for
  // train search (or a shared/saved station route needs resolving).
  const [trainDbWanted, setTrainDbWanted] = useState(
    () =>
      Boolean(shared?.originId && !getPlace(shared.originId)) ||
      Boolean(shared?.destId && !getPlace(shared.destId)),
  );
  const [selectedTrain, setSelectedTrain] = useState<TrainRecord | null>(null);
  const [trainRoute, setTrainRoute] = useState<TrainStop[] | null>(null);
  const [boardingIndex, setBoardingIndex] = useState(0);
  const [alightingIndex, setAlightingIndex] = useState(0);
  const [boardingDayOffset, setBoardingDayOffset] = useState(0);
  const trainRouteRequest = useRef(0);
  const [keepDurationForRoute, setKeepDurationForRoute] = useState<string | null>(null);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceActive, setServiceActive] = useState(0);
  const [recent, setRecent] = useState<SavedRoute[]>([]);
  const [favourites, setFavourites] = useState<SavedRoute[]>([]);
  const [theme, setTheme] = useState<ThemePreference>(() => readThemePreference());
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [weather, setWeather] = useState<WeatherState>({
    status: "idle",
    forecast: null,
    notice: "",
    freshnessLabel: null,
  });
  const [airportHints, setAirportHints] = useState<AirportHint[]>([]);
  const playRef = useRef<number | null>(null);
  const scrubRef = useRef(0);
  const playingRef = useRef(false);
  const resultRef = useRef<JourneyResult | null>(null);

  useEffect(() => {
    setRecent(loadRecentRoutes());
    setFavourites(loadFavouriteRoutes());
    applyTheme(theme);
    applyLocale(locale);
  }, []);

  useEffect(() => {
    const onPop = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const golden = page === "golden-hour";
    document.title = golden
      ? "Golden-hour moments — sunrise and sunset on your route | SunSeat"
      : "SunSeat — Which side of the train, bus, or flight to sit for shade or views";
    const description = golden
      ? "See when sunrise, sunset, and golden hour fall on your train, bus, or flight — local time, place on the route, and which window. Free NOAA solar calculation. No login."
      : "SunSeat tells you which window seat to book for shade, sunrise, sunset, or scenic views on trains, buses, and flights. Free, offline-capable solar calculator. No login.";
    const canonical = golden ? "https://getsunseat.pages.dev/golden-hour" : "https://getsunseat.pages.dev/";
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", canonical);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", canonical);
    document.querySelector('meta[property="og:title"]')?.setAttribute(
      "content",
      golden ? "Golden-hour moments — SunSeat" : "SunSeat — A Shenick Jain Product",
    );
    document.querySelector('meta[property="og:description"]')?.setAttribute(
      "content",
      golden
        ? "Timeline of sunrise, sunset, and golden hour on your planned journey, with window side, calendar reminders, and a shareable summary."
        : "Find the shaded window seat or the sunrise, sunset, and scenic side on Indian trains, buses, and flights.",
    );
  }, [page, t]);

  useEffect(() => {
    applyTheme(theme);
    writeThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readThemePreference() === "system") applyTheme("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Real timetable halts between the boarding and alighting stops, so a
  // picked train is analysed along its own line (not a generic corridor).
  const trainVia = useMemo<Waypoint[] | undefined>(() => {
    if (mode !== "train" || !selectedTrain || !trainRoute || alightingIndex <= boardingIndex) return undefined;
    const boarding = trainRoute[boardingIndex] ? trainStopPlace(trainRoute[boardingIndex]) : null;
    const alighting = trainRoute[alightingIndex] ? trainStopPlace(trainRoute[alightingIndex]) : null;
    if (!boarding || !alighting || boarding.id !== origin?.id || alighting.id !== destination?.id) return undefined;
    const via: Waypoint[] = [];
    for (let i = boardingIndex + 1; i < alightingIndex; i += 1) {
      const stop = trainStopPlace(trainRoute[i]);
      if (stop) via.push({ lat: stop.lat, lon: stop.lon, label: stop.city });
    }
    return via.length ? via : undefined;
  }, [mode, selectedTrain, trainRoute, boardingIndex, alightingIndex, origin, destination]);
  const distanceKm = origin && destination ? routeDistanceKm(origin, destination, mode, trainVia) : 0;
  const routeKey = `${origin?.id ?? ""}|${destination?.id ?? ""}|${mode}`;
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (routeKey !== seenRoute) {
    setSeenRoute(routeKey);
    // Applying a train/segment sets the real timetable duration for the new
    // route; only manual route changes fall back to the distance estimate.
    if (keepDurationForRoute !== routeKey) {
      setDurationEdited(false);
      setDurationDraft(null);
    }
  }
  const activeDuration = clampDuration(
    durationEdited || !origin || !destination ? durationMin : estimateDurationMin(distanceKm, mode),
  );
  const scheduleValid = Boolean(date) && Boolean(time) && !Number.isNaN(parseIsoDate(date).year);

  const result = useMemo(() => {
    if (!origin || !destination) return null;
    if (origin.id === destination.id || (origin.lat === destination.lat && origin.lon === destination.lon)) return null;
    if (!origin.modes.includes(mode) || !destination.modes.includes(mode)) return null;
    const { year, month, day } = parseIsoDate(date);
    const [hour, minute] = time.split(":").map(Number);
    if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) return null;
    const departureUtc = zonedTimeToUtc(year, month, day, hour, minute || 0, origin.tz);
    return analyzeJourney({
      mode,
      origin,
      destination,
      departureUtc,
      durationMin: activeDuration,
      priority,
      via: trainVia,
    });
  }, [origin, destination, date, time, activeDuration, mode, priority, trainVia]);
  const journeyKey = result
    ? `${result.origin.id}|${result.destination.id}|${result.departureUtc.getTime()}|${result.durationMin}|${mode}`
    : "";
  const [seenJourney, setSeenJourney] = useState(journeyKey);
  if (journeyKey !== seenJourney) {
    setSeenJourney(journeyKey);
    setScrub(0);
    setPlaying(false);
  }

  const shareWriteArmed = useRef(false);
  useEffect(() => {
    if (!result || pendingShare.current) return;
    // Don't overwrite a shared station-route URL (or pollute Recent) with
    // the default route before the train DB resolves the shared ids, and
    // don't record the untouched default route on first load.
    if (!shareWriteArmed.current) {
      shareWriteArmed.current = true;
      return;
    }
    setRecent(
      rememberRoute({
        mode,
        originId: result.origin.id,
        destId: result.destination.id,
        originLabel: result.origin.city,
        destLabel: result.destination.city,
      }),
    );
    writeShareParams({
      mode,
      originId: result.origin.id,
      destId: result.destination.id,
      date,
      time,
      durationMin: activeDuration,
      priority,
      layoutId,
    });
  }, [result, mode, date, time, activeDuration, priority, layoutId]);

  useEffect(() => {
    if (!result) {
      setWeather({ status: "idle", forecast: null, notice: "", freshnessLabel: null });
      return;
    }
    let cancelled = false;
    setWeather((current) => ({ ...current, status: "loading" }));
    const end = new Date(result.departureUtc.getTime() + result.durationMin * 60000);
    void loadJourneyWeather({
      origin: result.origin,
      destination: result.destination,
      start: result.departureUtc,
      end,
      online,
    }).then((next) => {
      if (!cancelled) setWeather(next);
    });
    return () => {
      cancelled = true;
    };
  }, [result, online]);

  useEffect(() => {
    if (!result) {
      setAirportHints([]);
      return;
    }
    let cancelled = false;
    setAirportHints([]);
    void loadAirportConditions({
      origin: result.origin,
      destination: result.destination,
      online,
    }).then((hints) => {
      if (!cancelled) setAirportHints(hints);
    });
    return () => {
      cancelled = true;
    };
  }, [result, online]);

  useEffect(() => {
    scrubRef.current = scrub;
  }, [scrub]);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const journey = resultRef.current;
    if (!journey) {
      setPlaying(false);
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      if (!playingRef.current) {
        playRef.current = null;
        return;
      }
      const current = resultRef.current;
      if (!current) {
        setPlaying(false);
        return;
      }
      const delta = Math.max(0, now - last);
      last = now;
      const next = Math.min(current.durationMin, scrubRef.current + (delta / PLAYBACK_MS) * current.durationMin);
      scrubRef.current = next;
      setScrub(next);
      if (next >= current.durationMin) {
        setPlaying(false);
        playRef.current = null;
        return;
      }
      playRef.current = requestAnimationFrame(tick);
    };
    playRef.current = requestAnimationFrame(tick);
    return () => {
      if (playRef.current != null) cancelAnimationFrame(playRef.current);
      playRef.current = null;
    };
  }, [playing]);

  const live = result
    ? sampleAt(
        result.path,
        result.departureUtc,
        result.durationMin,
        scrub,
        result.origin.city,
        result.origin,
        result.destination,
        result.cruiseAltitudeM,
      )
    : null;

  useEffect(() => {
    if (!trainDbWanted || trainDbReady) return;
    let cancelled = false;
    loadTrainDb()
      .then(() => { if (!cancelled) setTrainDbReady(true); })
      .catch(() => { if (!cancelled) setTrainDbFailed(true); });
    return () => { cancelled = true; };
  }, [trainDbWanted, trainDbReady]);

  // Shared links for train-segment routes carry station-<code> ids that are
  // not in the built-in place list; resolve them once the DB arrives.
  const sharedStationRestored = useRef(false);
  useEffect(() => {
    if (!trainDbReady || sharedStationRestored.current || !shared) return;
    sharedStationRestored.current = true;
    const nextOrigin =
      shared.originId && !getPlace(shared.originId) ? stationPlaceById(shared.originId) : null;
    const nextDest =
      shared.destId && !getPlace(shared.destId) ? stationPlaceById(shared.destId) : null;
    if (!nextOrigin && !nextDest) return;
    const finalOrigin = nextOrigin ?? origin;
    const finalDest = nextDest ?? destination;
    if (finalOrigin && finalDest) {
      setKeepDurationForRoute(`${finalOrigin.id}|${finalDest.id}|${shared.mode ?? "train"}`);
    }
    if (nextOrigin) setOrigin(nextOrigin);
    if (nextDest) setDestination(nextDest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainDbReady]);

  useEffect(() => {
    const pending = pendingShare.current;
    if (!pending) return;
    const originMissing = Boolean(pending.originId && !resolvePlace(pending.originId));
    const destMissing = Boolean(pending.destId && !resolvePlace(pending.destId));
    if ((originMissing || destMissing) && !trainDbReady && !trainDbFailed) return;
    const nextOrigin = pending.originId ? resolvePlace(pending.originId) : null;
    const nextDest = pending.destId ? resolvePlace(pending.destId) : null;
    pendingShare.current = null;
    if (nextOrigin) setOrigin(nextOrigin);
    if (nextDest) setDestination(nextDest);
    if (pending.durationMin && (nextOrigin || origin) && (nextDest || destination)) {
      const from = nextOrigin ?? origin;
      const to = nextDest ?? destination;
      if (from && to) setKeepDurationForRoute(`${from.id}|${to.id}|${pending.mode ?? mode}`);
      setDurationMin(pending.durationMin);
      setDurationEdited(true);
    }
  }, [trainDbReady, trainDbFailed, origin, destination, mode]);

  const serviceHits = mode === "train" && trainDbReady ? searchTrains(serviceQuery) : [];
  const unknownTrain = isUnknownTrainNumber(serviceQuery, mode);
  const localized = result ? localizedVerdict(result, priority, t) : null;
  const weatherSummary =
    result && weather.forecast
      ? summariseJourneyWeather(
          weather.forecast,
          result.departureUtc,
          new Date(result.departureUtc.getTime() + result.durationMin * 60000),
        )
      : null;

  function applyTrain(train: TrainRecord) {
    const nextOrigin = resolveTrainEndpoint(train.from[0], train.from[1]);
    const nextDest = resolveTrainEndpoint(train.to[0], train.to[1]);
    // Even when an endpoint has no coordinates in the database, select the
    // train and open its route: the boarding/alighting picker can still
    // calculate shade for the stops that do have coordinates. Never a
    // silent no-op.
    setTrainApplyError(
      nextOrigin && nextDest ? "" : t("trainApplyFailed", { name: `${train.n} ${train.name}` }),
    );
    setSelectedTrain(train);
    setTrainRoute(null);
    setBoardingIndex(0);
    setAlightingIndex(0);
    setBoardingDayOffset(0);
    if (nextOrigin && nextDest) {
      setKeepDurationForRoute(`${nextOrigin.id}|${nextDest.id}|train`);
      setOrigin(nextOrigin);
      setDestination(nextDest);
    }
    const request = ++trainRouteRequest.current;
    loadTrainRoute(train)
      .then((route) => {
        if (trainRouteRequest.current !== request) return;
        setTrainRoute(route);
        if (route.length < 2) return;
        if (nextOrigin && nextDest) {
          setAlightingIndex(route.length - 1);
          if (train.src === 0) {
            // Route-stop timing is authoritative: 75 shipped records have a
            // duration short by 1-2 days (missing day numbers in source).
            const timing = trainSegmentTiming(route, 0, route.length - 1);
            if (timing) {
              setTime(timing.dep);
              setDurationMin(clampDuration(timing.durationMin));
              setTimetableDuration(clampDuration(timing.durationMin));
              setDurationEdited(true);
              setDurationDraft(null);
            }
          }
          return;
        }
        const firstUsable = route.findIndex((stop) => trainStopPlace(stop));
        let lastUsable = -1;
        for (let i = route.length - 1; i >= 0; i--) {
          if (trainStopPlace(route[i])) { lastUsable = i; break; }
        }
        if (firstUsable >= 0 && lastUsable > firstUsable) {
          applySegment(train, route, firstUsable, lastUsable);
        }
      })
      .catch(() => {
        if (trainRouteRequest.current === request) setTrainRoute([]);
      });
    if (train.src === 0 && train.dep) {
      // Official Trains at a Glance 2026 timetable: auto-fill real times.
      setTime(train.dep);
      if (train.dur) {
        setDurationMin(clampDuration(train.dur));
        setTimetableDuration(clampDuration(train.dur));
        setDurationEdited(true);
      } else setDurationEdited(false);
    } else {
      // Archived 2016 supplement: route only, times come from the ticket.
      setDurationEdited(false);
    }
    setServiceQuery(`${train.n} · ${trainDisplayName(train)}`);
    setServiceOpen(false);
  }

  function clearSelectedTrain() {
    trainRouteRequest.current += 1;
    setSelectedTrain(null);
    setTrainRoute(null);
    setBoardingIndex(0);
    setAlightingIndex(0);
    setBoardingDayOffset(0);
  }

  function applyTrainSegment(route: TrainStop[], nextBoarding: number, nextAlighting: number) {
    if (!selectedTrain) return;
    applySegment(selectedTrain, route, nextBoarding, nextAlighting);
  }

  function applySegment(train: TrainRecord, route: TrainStop[], nextBoarding: number, nextAlighting: number) {
    if (nextAlighting <= nextBoarding) return;
    const boardingPlace = trainStopPlace(route[nextBoarding]);
    const alightingPlace = trainStopPlace(route[nextAlighting]);
    if (!boardingPlace || !alightingPlace) return;
    setBoardingIndex(nextBoarding);
    setAlightingIndex(nextAlighting);
    setKeepDurationForRoute(`${boardingPlace.id}|${alightingPlace.id}|train`);
    setOrigin(boardingPlace);
    setDestination(alightingPlace);
    if (train.src === 0) {
      // Official timetable: segment departure, duration and boarding date
      // all come from the real stops, so shade covers only this segment.
      const timing = trainSegmentTiming(route, nextBoarding, nextAlighting);
      if (timing) {
        setTime(timing.dep);
        setDurationMin(clampDuration(timing.durationMin));
        setTimetableDuration(clampDuration(timing.durationMin));
        setDurationEdited(true);
        setDurationDraft(null);
        if (timing.boardingDayOffset !== boardingDayOffset) {
          setDate((current) => addDaysIso(current, timing.boardingDayOffset - boardingDayOffset));
          setBoardingDayOffset(timing.boardingDayOffset);
        }
      }
    } else {
      // Archived route only: places change, times still come from the ticket.
      setDurationEdited(false);
    }
  }

  function applySaved(route: SavedRoute) {
    const finish = (nextOrigin: Place | null | undefined, nextDest: Place | null | undefined) => {
      if (!nextOrigin || !nextDest) return;
      clearSelectedTrain();
      setMode(route.mode);
      setOrigin(nextOrigin);
      setDestination(nextDest);
      setDurationEdited(false);
    };
    const nextOrigin = resolvePlace(route.originId);
    const nextDest = resolvePlace(route.destId);
    if (nextOrigin && nextDest) {
      finish(nextOrigin, nextDest);
      return;
    }
    // Station-id routes need the train DB; load it, then apply.
    setTrainDbWanted(true);
    loadTrainDb()
      .then(() => {
        setTrainDbReady(true);
        finish(resolvePlace(route.originId), resolvePlace(route.destId));
      })
      .catch(() => setTrainDbFailed(true));
  }

  function applyCorridor(id: string) {
    const corridor = POPULAR_CORRIDORS.find((item) => item.id === id);
    if (!corridor) return;
    const nextOrigin = getPlace(corridor.originId);
    const nextDest = getPlace(corridor.destId);
    if (!nextOrigin || !nextDest) return;
    clearSelectedTrain();
    setMode(corridor.mode);
    setOrigin(nextOrigin);
    setDestination(nextDest);
    setDurationEdited(false);
    setPriority("shade");
  }

  function changeMode(next: TravelMode) {
    clearSelectedTrain();
    setMode(next);
    setOrigin((current) => (current ? adaptPlace(current, next) : current));
    setDestination((current) => (current ? adaptPlace(current, next) : current));
    setDurationEdited(false);
    setLayoutId(defaultLayoutId(next));
  }

  function modeNote(current: TravelMode): string {
    if (current === "train") return t("noteTrain");
    if (current === "bus") return t("noteBus");
    return t("noteFlight");
  }

  function classLabel(klass: JourneyResult["samples"][number]["klass"]): string {
    if (klass === "left-sun") return t("klassLeft");
    if (klass === "right-sun") return t("klassRight");
    if (klass === "overhead") return t("klassOverhead");
    if (klass === "night") return t("klassNight");
    if (klass === "twilight") return t("klassTwilight");
    if (klass === "ahead") return t("klassAhead");
    return t("klassBehind");
  }

  async function shareCard() {
    if (!result) return;
    setShareNote("");
    try {
      const blob = await renderShareCard(result, priority);
      const file = new File([blob], "sunseat-window.png", { type: "image/png" });
      const text = summaryText(result, priority);
      const url = shareUrlFromState({
        mode,
        originId: result.origin.id,
        destId: result.destination.id,
        date,
        time,
        durationMin: activeDuration,
        priority,
        layoutId,
      });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "SunSeat", text, url });
        setShareNote(t("shareOpened"));
        return;
      }
      downloadBlob(blob, "sunseat-window.png");
      setShareNote(t("shareDownloaded"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareNote(t("shareFailed"));
    }
  }

  async function downloadCard() {
    if (!result) return;
    try {
      const blob = await renderShareCard(result, priority);
      downloadBlob(blob, "sunseat-window.png");
      setShareNote(t("pngSaved"));
    } catch { setShareNote(t("shareFailed")); }
  }

  async function copySummary() {
    if (!result) return;
    try { await navigator.clipboard.writeText(summaryText(result, priority)); setShareNote(t("summaryCopied")); }
    catch { setShareNote(t("shareFailed")); }
  }

  async function copyLink() {
    if (!result) return;
    const url = shareUrlFromState({
      mode,
      originId: result.origin.id,
      destId: result.destination.id,
      date,
      time,
      durationMin: activeDuration,
      priority,
      layoutId,
    });
    try { await navigator.clipboard.writeText(url); setShareNote(t("linkCopied")); }
    catch { setShareNote(t("shareFailed")); }
  }

  function cycleTheme() {
    setTheme((current) => (current === "system" ? "light" : current === "light" ? "dark" : "system"));
  }

  function goTo(next: AppPage) {
    const path = pathForPage(next);
    const search = window.location.search;
    window.history.pushState(null, "", `${path}${search}`);
    setPage(next);
    window.scrollTo(0, 0);
  }

  const shareState = useMemo(
    () =>
      result
        ? {
            mode,
            originId: result.origin.id,
            destId: result.destination.id,
            date,
            time,
            durationMin: activeDuration,
            priority,
            layoutId,
          }
        : null,
    [result, mode, date, time, activeDuration, priority, layoutId],
  );

  return (
    <div className="page">
      <a className="skip-link" href="#planner">
        {t("skipToPlanner")}
      </a>
      <header className="hero">
        <div className="toolbar">
          <p className={`status-pill ${online ? "is-online" : "is-offline"}`} role="status">
            {online ? t("online") : t("offline")}
          </p>
          <label className="toolbar-field">
            {t("language")}
            <select
              aria-label={t("language")}
              value={locale}
              onChange={(event) => setLocale(event.target.value as Locale)}
            >
              {LOCALES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="theme-toggle" onClick={cycleTheme} aria-label={`${t("theme")}: ${theme}`}>
            {t("theme")}: {theme === "light" ? t("themeLight") : theme === "dark" ? t("themeDark") : t("themeSystem")}
          </button>
        </div>
        <p className="eyebrow">{page === "golden-hour" ? t("goldenHourEyebrow") : t("eyebrow")}</p>
        <h1>{page === "golden-hour" ? t("goldenHourTitle") : t("productName")}</h1>
        <p className="lede">{page === "golden-hour" ? t("goldenHourPageLede") : t("lede")}</p>
        <p className="credit">{t("productCredit")}</p>
        {!online && <p className="hint">{t("offlineWeather")}</p>}
      </header>

      <nav className="site-nav" aria-label={t("siteNav")}>
        <a
          href={`/${typeof window === "undefined" ? "" : window.location.search}`}
          className={page === "home" ? "on" : ""}
          aria-current={page === "home" ? "page" : undefined}
          onClick={(event) => {
            event.preventDefault();
            goTo("home");
          }}
        >
          {t("navHome")}
        </a>
        <a
          href={`/golden-hour${typeof window === "undefined" ? "" : window.location.search}`}
          className={page === "golden-hour" ? "on" : ""}
          aria-current={page === "golden-hour" ? "page" : undefined}
          onClick={(event) => {
            event.preventDefault();
            goTo("golden-hour");
          }}
        >
          {t("navGoldenHour")}
        </a>
      </nav>

      <div className="mode-switch" role="tablist" aria-label={t("travelMode")}>
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={mode === item.id ? "on" : ""}
            onClick={() => changeMode(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {result && localized && (
        <a className="verdict-banner" href="#verdict">
          <span>{t("yourWindow")}</span>
          <strong>{localized.headline}</strong>
        </a>
      )}

      <section className="presets" aria-label={t("popularCorridors")}>
        {POPULAR_CORRIDORS.map((corridor) => (
          <button key={corridor.id} type="button" onClick={() => applyCorridor(corridor.id)}>
            <strong>{t(CORRIDOR_TITLES[corridor.id] ?? "popularCorridors")}</strong>
            <span>{corridor.detail === "Train" ? t("detailTrain") : corridor.detail === "Bus" ? t("detailBus") : t("detailFlight")}</span>
          </button>
        ))}
      </section>

      <section className="panel form-panel" id="planner">
        {mode === "train" && (
          <div className="service-search">
            <label htmlFor="train-search">{t("trainSearch")}</label>
            <input
              id="train-search"
              value={serviceQuery}
              placeholder={t("trainSearchPlaceholder")}
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={serviceOpen && (serviceHits.length > 0 || unknownTrain)}
              aria-controls="train-search-list"
              aria-autocomplete="list"
              onFocus={() => { setServiceOpen(true); setTrainDbWanted(true); }}
              onBlur={() => {
                window.setTimeout(() => setServiceOpen(false), 120);
              }}
              onChange={(event) => {
                setServiceQuery(event.target.value);
                setServiceOpen(true);
                setServiceActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setServiceOpen(true);
                  setServiceActive((index) => Math.min(Math.max(serviceHits.length - 1, 0), index + 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setServiceActive((index) => Math.max(0, index - 1));
                } else if (event.key === "Enter" && serviceHits[serviceActive]) {
                  event.preventDefault();
                  applyTrain(serviceHits[serviceActive]);
                } else if (event.key === "Escape") {
                  setServiceOpen(false);
                }
              }}
            />
            {serviceOpen && serviceHits.length > 0 && (
              <ul className="suggest static" id="train-search-list" role="listbox" aria-label={t("trainSearchAria")}>
                {serviceHits.map((service, index) => (
                  <li key={`${service.n}-${service.src}-${service.valid?.from ?? ""}`}>
                    <button
                      type="button"
                      className={index === serviceActive ? "active" : ""}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => applyTrain(service)}
                    >
                      <strong>
                        {service.n} · {trainDisplayName(service)}
                      </strong>
                      <span>
                        {service.from[1]} → {service.to[1]}
                        {service.src === 0 && service.dep ? ` · ${service.dep}` : ""}
                        {daysLabel(service) ? ` · ${daysLabel(service)}` : ""}
                        {service.src === 1 ? ` · ${t("trainArchived")}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {unknownTrain && (
              <p className="hint train-miss" role="status">
                {t("unknownTrain", { code: serviceQuery.trim() })}
              </p>
            )}
            {trainDbReady && serviceQuery.trim() && serviceHits.length === 0 && !unknownTrain && (
              <p className="hint train-miss" role="status">
                {t("trainNoMatch", { query: serviceQuery.trim() })}
              </p>
            )}
            {trainApplyError && (
              <p className="hint train-miss" role="status">
                {trainApplyError}
              </p>
            )}
            {trainDbWanted && !trainDbReady && !trainDbFailed && <p className="hint" role="status">{t("trainDbLoading")}</p>}
            {trainDbFailed && <p className="hint train-miss" role="status">{t("trainDbFailed")}</p>}
            {trainDbReady && (
              <p className="hint">
                {t("trainDbCount", { count: knownTrainCount().toLocaleString("en-IN") })}
              </p>
            )}
            {selectedTrain && (
              <div className="hint train-selected" role="status">
                <p>
                  <strong>{selectedTrain.n} · {trainDisplayName(selectedTrain)}</strong>
                  {" · "}{selectedTrain.from[1]} → {selectedTrain.to[1]}
                  {selectedTrain.src === 0 && selectedTrain.dep
                    ? ` · ${t("trainDepArr", { dep: selectedTrain.dep, arr: selectedTrain.arr ?? "—" })}`
                    : ""}
                  {daysLabel(selectedTrain) ? ` · ${daysLabel(selectedTrain)}` : ""}
                  {selectedTrain.classes?.length ? ` · ${selectedTrain.classes.join(" ")}` : ""}
                </p>
                <p>{selectedTrain.src === 0 ? t("trainSourceTag") : t("trainSourceArchived")}</p>
                {(!stationPlace(selectedTrain.from[0], selectedTrain.from[1]) ||
                  !stationPlace(selectedTrain.to[0], selectedTrain.to[1])) && (
                  <p className="train-miss">{t("trainEndpointNoCoords")}</p>
                )}
                {runsOn(selectedTrain, addDaysIso(date, -boardingDayOffset)) === false && (
                  <p className="train-miss">{t("trainNotRunning")}</p>
                )}
                {trainRoute === null && <p role="status">{t("trainRouteLoading")}</p>}
                {trainRoute && trainRoute.length >= 2 && (
                  <div className="train-segment">
                    <label>
                      {t("trainBoarding")}
                      <select
                        aria-label={t("trainBoarding")}
                        value={boardingIndex}
                        onChange={(event) =>
                          applyTrainSegment(trainRoute, Number(event.target.value), alightingIndex)
                        }
                      >
                        {trainRoute.map((stop, i) => (
                          <option key={i} value={i} disabled={i >= alightingIndex || !trainStopPlace(stop)}>
                            {stop.name}
                            {stop.code ? ` (${stop.code})` : ""}
                            {stop.dep ?? stop.arr ? ` · ${stop.dep ?? stop.arr}` : ""}
                            {stop.day && stop.day > 1 ? ` · day ${stop.day}` : ""}
                            {!trainStopPlace(stop) ? ` · ${t("trainStopNoCoords")}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("trainAlighting")}
                      <select
                        aria-label={t("trainAlighting")}
                        value={alightingIndex}
                        onChange={(event) =>
                          applyTrainSegment(trainRoute, boardingIndex, Number(event.target.value))
                        }
                      >
                        {trainRoute.map((stop, i) => (
                          <option key={i} value={i} disabled={i <= boardingIndex || !trainStopPlace(stop)}>
                            {stop.name}
                            {stop.code ? ` (${stop.code})` : ""}
                            {stop.arr ?? stop.dep ? ` · ${stop.arr ?? stop.dep}` : ""}
                            {stop.day && stop.day > 1 ? ` · day ${stop.day}` : ""}
                            {!trainStopPlace(stop) ? ` · ${t("trainStopNoCoords")}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>{t("trainSegmentNote")}</p>
                    {selectedTrain.src === 0 &&
                      (() => {
                        const timing = trainSegmentTiming(trainRoute, boardingIndex, alightingIndex);
                        return timing ? (
                          <p>
                            {t("trainSegmentSummary", {
                              from: trainRoute[boardingIndex].name,
                              dep: timing.dep,
                              to: trainRoute[alightingIndex].name,
                              arr: timing.arr,
                              duration: formatDuration(timing.durationMin, locale),
                            })}
                          </p>
                        ) : null;
                      })()}
                  </div>
                )}
                {trainRoute && trainRoute.length >= 2 ? (
                  <ol className="train-route">
                    {trainRoute.map((stop, i) => (
                      <li key={i}>
                        {stop.name}{stop.code ? ` (${stop.code})` : ""}
                        {stop.arr ? ` · arr ${stop.arr}` : ""}{stop.dep ? ` · dep ${stop.dep}` : ""}
                        {stop.day && stop.day > 1 ? ` · day ${stop.day}` : ""}
                      </li>
                    ))}
                  </ol>
) : null}
              </div>
            )}
          </div>
        )}

        <div className="route-row">
          <PlaceField
            label={t("from")}
            mode={mode}
            value={origin}
            placeholder={t("placePlaceholder")}
            onChange={(place) => {
              clearSelectedTrain();
              setOrigin(place);
            }}
          />
          <button
            type="button"
            className="swap"
            aria-label={t("swapAria")}
            onClick={() => {
              clearSelectedTrain();
              setOrigin(destination);
              setDestination(origin);
              setDurationEdited(false);
            }}
          >
            {t("swap")}
          </button>
          <PlaceField
            label={t("to")}
            mode={mode}
            value={destination}
            placeholder={t("placePlaceholder")}
            onChange={(place) => {
              clearSelectedTrain();
              setDestination(place);
            }}
          />
        </div>

        <div className="when-row">
          <label>
            {t("date")}
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            {t("departure")}
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
          <label>
            {t("durationMin")}
            <input
              type="number"
              min={MIN_DURATION_MIN}
              max={MAX_DURATION_MIN}
              step={5}
              value={durationDraft ?? String(activeDuration)}
              onChange={(event) => {
                const raw = event.target.value;
                setDurationEdited(true);
                setDurationDraft(raw);
                const parsed = Number(raw);
                if (raw.trim() !== "" && Number.isFinite(parsed) && parsed >= MIN_DURATION_MIN && parsed <= MAX_DURATION_MIN) {
                  setDurationMin(parsed);
                }
              }}
              onBlur={() => {
                const raw = durationDraft ?? String(activeDuration);
                setDurationMin(clampDuration(raw.trim() === "" ? MIN_DURATION_MIN : Number(raw)));
                setDurationDraft(null);
              }}
            />
          </label>
        </div>
        <p className="hint">
          {origin ? t("timesUse", { city: origin.city, tz: origin.tz.replace("_", " ") }) : t("chooseRoute")}{" "}
          {distanceKm > 0 ? t("aboutDistance", { km: Math.round(distanceKm), duration: formatDuration(activeDuration, locale) }) : ""}
          {selectedTrain?.src === 0 && durationEdited && timetableDuration === activeDuration
            ? ` ${t("durationTimetable")}`
            : durationEdited
              ? ` ${t("durationEdited")}`
              : ` ${t("durationEstimated")}`}
        </p>

        <div className="chip-row">
          <button
            type="button"
            onClick={() => {
              clearSelectedTrain();
              setOrigin(destination);
              setDestination(origin);
              setDurationEdited(false);
            }}
          >
            {t("reverseJourney")}
          </button>
          {origin && destination && (
            <button
              type="button"
              onClick={() =>
                setFavourites(
                  toggleFavourite({
                    mode,
                    originId: origin.id,
                    destId: destination.id,
                    originLabel: origin.city,
                    destLabel: destination.city,
                  }),
                )
              }
            >
              {isFavourite(mode, origin.id, destination.id) ? t("unfavouriteRoute") : t("favouriteRoute")}
            </button>
          )}
        </div>

        {(recent.length > 0 || favourites.length > 0) && (
          <div className="saved-routes">
            {favourites.length > 0 && (
              <div>
                <p className="hint">{t("favouriteRoutes")}</p>
                <div className="chip-row">
                  {favourites.map((route) => (
                    <button key={route.id} type="button" onClick={() => applySaved(route)}>
                      {route.originLabel} → {route.destLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {recent.length > 0 && (
              <div>
                <p className="hint">{t("recentSearches")}</p>
                <div className="chip-row">
                  {recent.map((route) => (
                    <button key={route.id} type="button" onClick={() => applySaved(route)}>
                      {route.originLabel} → {route.destLabel}
                      <span>
                        {route.mode === "train" ? t("modeTrain") : route.mode === "bus" ? t("modeBus") : t("modeFlight")}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="priority" role="group" aria-label={t("seatPriority")}>
          <button type="button" className={priority === "shade" ? "on" : ""} onClick={() => setPriority("shade")}>
            {t("maxShade")}
          </button>
          <button type="button" className={priority === "views" ? "on" : ""} onClick={() => setPriority("views")}>
            {t("bestSunViews")}
          </button>
        </div>
        <p className="note">{modeNote(mode)}</p>
      </section>

      {!result && (
        <section className="panel empty">
          <h2>
            {!origin || !destination
              ? t("chooseTwoPlaces")
              : origin.id === destination.id || (origin.lat === destination.lat && origin.lon === destination.lon)
                ? t("chooseDifferentPlaces")
                : !origin.modes.includes(mode) || !destination.modes.includes(mode)
                  ? t("routeUnavailable")
                  : !scheduleValid
                    ? t("chooseDateTime")
                    : t("chooseTwoPlaces")}
          </h2>
          <p>{t("emptyHint")}</p>
        </section>
      )}

      {result && live && localized && page === "golden-hour" && shareState && (
        <div className="results-wrap">
          <GoldenHourPanel result={result} shareState={shareState} />
        </div>
      )}

      {result && live && localized && page === "home" && (
        <div className="results-wrap">
          <div className="mode-switch result-tabs" role="tablist" aria-label={t("resultSections")}>
            {(
              [
                ["verdict", "tabVerdict"],
                ["seats", "tabSeats"],
                ["scenic", "tabScenic"],
                ["compass", "tabCompass"],
                ["tools", "tabTools"],
              ] as [ResultTab, MessageKey][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "on" : ""}
                onClick={() => setTab(id)}
              >
                {t(label)}
              </button>
            ))}
          </div>

          {tab === "verdict" && (
            <div className="results">
              <section className="verdict panel" id="verdict">
                <p className="eyebrow">{t("yourWindow")}</p>
                <h2>{localized.headline}</h2>
                <p>{localized.detail}</p>
                <p className="confidence">{result.routeLabel}</p>
                {result.routeNotes.map((note) => (
                  <p key={note} className="hint">
                    {note}
                  </p>
                ))}
                {result.altitudeNote && <p className="hint">{result.altitudeNote}</p>}
                <div className="bars">
                  <ShadeBar
                    label={t("leftShade")}
                    value={result.leftShadePct}
                    active={result.verdict.side === "left"}
                  />
                  <ShadeBar
                    label={t("rightShade")}
                    value={result.rightShadePct}
                    active={result.verdict.side === "right"}
                  />
                </div>
                <div className="stats triple">
                  <div>
                    <span>{t("daylightDuration")}</span>
                    <strong>{t("minutes", { n: Math.round(result.daylightMin) })}</strong>
                  </div>
                  <div>
                    <span>{t("nighttimeDuration")}</span>
                    <strong>{t("minutes", { n: Math.round(result.nighttimeMin) })}</strong>
                  </div>
                  <div>
                    <span>{t("directSunlight")}</span>
                    <strong>
                      L {Math.round(result.leftDirectSunMin)} · R {Math.round(result.rightDirectSunMin)} min
                    </strong>
                  </div>
                </div>
                <div className="stats">
                  <div>
                    <span>{t("harshSunLeft")}</span>
                    <strong>{t("minutes", { n: Math.round(result.leftHarshMin) })}</strong>
                  </div>
                  <div>
                    <span>{t("harshSunRight")}</span>
                    <strong>{t("minutes", { n: Math.round(result.rightHarshMin) })}</strong>
                  </div>
                </div>
              </section>

              {shareState ? <GoldenHourPanel result={result} shareState={shareState} compact /> : null}

              <section className="panel cabin-panel">
                <div className="cabin-head">
                  <div>
                    <p className="eyebrow">{t("cabinSunView")}</p>
                    <h2>
                      {formatClock(live.utc, result.displayTz)}
                      {isoDateInZone(live.utc, result.displayTz) !== isoDateInZone(result.departureUtc, result.displayTz) ? (
                        <span className="place-now">{formatDateLabel(live.utc, result.displayTz)}</span>
                      ) : null}
                      <span className="place-now">{live.placeLabel}</span>
                    </h2>
                  </div>
                  <p className="live-side">{classLabel(live.klass)}</p>
                </div>
                <div className="timeline">
                  <div className="timeline-controls">
                    <button
                      type="button"
                      className="play"
                      aria-label={playing ? t("pauseAria") : t("playAria")}
                      onClick={() => {
                        if (!result) return;
                        if (playing) {
                          playingRef.current = false;
                          setPlaying(false);
                          return;
                        }
                        if (scrub >= result.durationMin) {
                          scrubRef.current = 0;
                          setScrub(0);
                        }
                        playingRef.current = true;
                        setPlaying(true);
                      }}
                    >
                      {playing ? t("pause") : t("play")}
                    </button>
                    <span>
                      {formatClock(result.departureUtc, result.displayTz)} →{" "}
                      {formatClock(new Date(result.departureUtc.getTime() + result.durationMin * 60000), result.displayTz)}
                    </span>
                  </div>
                  <label className="scrub-label" htmlFor="journey-scrub">
                    {t("journeyTimeline")}
                  </label>
                  <input
                    id="journey-scrub"
                    type="range"
                    min={0}
                    max={result.durationMin}
                    step={1}
                    value={Math.round(scrub)}
                    onPointerDown={() => {
                      playingRef.current = false;
                      setPlaying(false);
                    }}
                    onInput={(event) => {
                      const next = Number(event.currentTarget.value);
                      playingRef.current = false;
                      setPlaying(false);
                      setScrub(next);
                    }}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      playingRef.current = false;
                      setPlaying(false);
                      setScrub(next);
                    }}
                  />
                  <div className="strips" aria-hidden="true">
                    <Strip result={result} side="left" />
                    <Strip result={result} side="right" />
                  </div>
                  <div className="strip-legend">
                    <span>{t("left")}</span>
                    <span>{t("right")}</span>
                  </div>
                  <p className="hint">
                    {t("left")}: {Math.round(result.leftShadePct)}% · {t("right")}: {Math.round(result.rightShadePct)}%
                  </p>
                </div>
                <CabinView mode={mode} sample={live} />
                <dl className="readout">
                  <div>
                    <dt>{t("heading")}</dt>
                    <dd>{Math.round(live.heading)}°</dd>
                  </div>
                  <div>
                    <dt>{t("sunElevation")}</dt>
                    <dd>{live.apparentElevation.toFixed(1)}°</dd>
                  </div>
                  <div>
                    <dt>{t("sunAzimuth")}</dt>
                    <dd>{Math.round(live.azimuth)}°</dd>
                  </div>
                  <div>
                    <dt>{t("leftWindow")}</dt>
                    <dd>{live.leftShaded ? t("noDirectSun") : t("inSun")}</dd>
                  </div>
                  <div>
                    <dt>{t("rightWindow")}</dt>
                    <dd>{live.rightShaded ? t("noDirectSun") : t("inSun")}</dd>
                  </div>
                </dl>
              </section>

              <AirportConditionsHint hints={airportHints} />
              <WeatherPanel result={result} weather={weather} />
              <ComfortScore result={result} meanCloudCoverPct={weatherSummary?.meanCloudCoverPct ?? null} />

              <section className="panel share-panel">
                <p className="eyebrow">{t("shareEyebrow")}</p>
                <h2>{t("shareTitle")}</h2>
                <div className="share-actions">
                  <button type="button" className="primary" onClick={() => void shareCard()}>
                    {t("share")}
                  </button>
                  <button type="button" onClick={() => void downloadCard()}>
                    {t("downloadPng")}
                  </button>
                  <button type="button" onClick={() => void copySummary()}>
                    {t("copySummary")}
                  </button>
                  <button type="button" onClick={() => void copyLink()}>
                    {t("copyLink")}
                  </button>
                </div>
                {shareNote && <p className="hint">{shareNote}</p>}
              </section>
            </div>
          )}

          <Suspense fallback={<p className="hint">{t("loadingPanel")}</p>}>
            {tab === "seats" && (
              <SeatMap mode={mode} preferredSide={result.verdict.side} layoutId={layoutId} onLayoutChange={setLayoutId} />
            )}
            {tab === "scenic" && <ScenicPanel result={result} />}
            {tab === "compass" && <SunCompass />}
            {tab === "tools" && origin && destination && (
              <PlannerPanel
                result={result}
                mode={mode}
                origin={origin}
                destination={destination}
                date={date}
                time={time}
                durationMin={activeDuration}
                priority={priority}
                onApplyTime={(nextTime, nextDate) => { setTime(nextTime); if (nextDate) setDate(nextDate); }}
              />
            )}
          </Suspense>
        </div>
      )}

      <footer>
        <p>{t("footerCredit")}</p>
        <p>{t("footerSolar")}</p>
        <p>
          <strong>{t("privacyTitle")}. </strong>
          {t("privacyBody")}
        </p>
        <MoreFreeTools />
      </footer>
    </div>
  );
}

function ShadeBar({ label, value, active }: { label: string; value: number; active: boolean }) {
  return (
    <div className={`shade-bar ${active ? "active" : ""}`}>
      <div className="shade-bar-label">
        <span>{label}</span>
        <strong>{Math.round(value)}%</strong>
      </div>
      <div className="track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
        <div className="fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

function Strip({ result, side }: { result: JourneyResult; side: "left" | "right" }) {
  return (
    <div className="strip">
      {result.samples.map((sample) => {
        const shaded = side === "left" ? sample.leftShaded : sample.rightShaded;
        const tone = sample.klass === "night" || sample.klass === "twilight" ? "night" : shaded ? "shade" : "sun";
        return <span key={`${side}-${sample.minutes}`} className={tone} />;
      })}
    </div>
  );
}
