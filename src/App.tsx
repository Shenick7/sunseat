import { useEffect, useMemo, useRef, useState } from "react";
import { CabinView } from "./components/CabinView";
import { PlaceField } from "./components/PlaceField";
import { PlannerPanel } from "./components/PlannerPanel";
import { SeatMap } from "./components/SeatMap";
import { POPULAR_CORRIDORS } from "./lib/corridors";
import {
  analyzeJourney,
  estimateDurationMin,
  routeDistanceKm,
  sampleAt,
  summaryText,
  type JourneyResult,
} from "./lib/journey";
import { getPlace, PLACES } from "./lib/places";
import { downloadBlob, renderShareCard } from "./lib/shareCard";
import {
  isFavourite,
  loadFavouriteRoutes,
  loadRecentRoutes,
  rememberRoute,
  toggleFavourite,
  type SavedRoute,
} from "./lib/storage";
import { searchServices } from "./lib/trains";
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
import type { Place, Priority, TravelMode } from "./lib/types";

const MODES: { id: TravelMode; label: string }[] = [
  { id: "train", label: "Train" },
  { id: "bus", label: "Bus" },
  { id: "flight", label: "Flight" },
];

type ResultTab = "verdict" | "seats" | "tools";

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
const MAX_DURATION_MIN = 1800;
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

function modeNote(mode: TravelMode): string {
  if (mode === "train") {
    return "Indian coaches have seats facing both ways. Left and Right mean the window on your left or right when you face the direction the train is moving. Coach direction is not guaranteed until boarding.";
  }
  if (mode === "bus") {
    return "Left and Right are the windows on your left and right when you face the front of the bus. Works for AC sleeper and seater coaches.";
  }
  return "Window A is on the left when you face the nose. Window F is on the right. Rows in the middle of the wing can still see the same sun side.";
}

function classLabel(klass: JourneyResult["samples"][number]["klass"]): string {
  if (klass === "left-sun") return "Direct sun on the left";
  if (klass === "right-sun") return "Direct sun on the right";
  if (klass === "overhead") return "Sun overhead";
  if (klass === "night") return "Night";
  if (klass === "twilight") return "Twilight";
  if (klass === "ahead") return "Sun ahead";
  return "Sun behind";
}

export default function App() {
  const initialOrigin = getPlace("station-mas")!;
  const initialDest = getPlace("station-sbc")!;
  const initialSchedule = sensibleDeparture(initialOrigin.tz);
  const initialDistance = routeDistanceKm(initialOrigin, initialDest, "train");

  const [mode, setMode] = useState<TravelMode>("train");
  const [origin, setOrigin] = useState<Place | null>(initialOrigin);
  const [destination, setDestination] = useState<Place | null>(initialDest);
  const [date, setDate] = useState(initialSchedule.date);
  const [time, setTime] = useState(initialSchedule.time);
  const [durationMin, setDurationMin] = useState(estimateDurationMin(initialDistance, "train"));
  const [durationEdited, setDurationEdited] = useState(false);
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  const [priority, setPriority] = useState<Priority>("shade");
  const [scrub, setScrub] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [tab, setTab] = useState<ResultTab>("verdict");
  const [serviceQuery, setServiceQuery] = useState("");
  const [recent, setRecent] = useState<SavedRoute[]>([]);
  const [favourites, setFavourites] = useState<SavedRoute[]>([]);
  const playRef = useRef<number | null>(null);
  const scrubRef = useRef(0);
  const resultRef = useRef<JourneyResult | null>(null);

  useEffect(() => {
    setRecent(loadRecentRoutes());
    setFavourites(loadFavouriteRoutes());
  }, []);

  const distanceKm = origin && destination ? routeDistanceKm(origin, destination, mode) : 0;
  const routeKey = `${origin?.id ?? ""}|${destination?.id ?? ""}|${mode}`;
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (routeKey !== seenRoute) {
    setSeenRoute(routeKey);
    setDurationEdited(false);
    setDurationDraft(null);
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
    });
  }, [origin, destination, date, time, activeDuration, mode, priority]);
  const journeyKey = result
    ? `${result.origin.id}|${result.destination.id}|${result.departureUtc.getTime()}|${result.durationMin}|${mode}`
    : "";
  const [seenJourney, setSeenJourney] = useState(journeyKey);
  if (journeyKey !== seenJourney) {
    setSeenJourney(journeyKey);
    setScrub(0);
    setPlaying(false);
  }

  useEffect(() => {
    if (!result) return;
    setRecent(
      rememberRoute({
        mode,
        originId: result.origin.id,
        destId: result.destination.id,
        originLabel: result.origin.city,
        destLabel: result.destination.city,
      }),
    );
  }, [result, mode]);

  useEffect(() => {
    scrubRef.current = scrub;
  }, [scrub]);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    if (!playing) return;
    const journey = resultRef.current;
    if (!journey) {
      setPlaying(false);
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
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

  const serviceHits = searchServices(serviceQuery, mode);

  function applySaved(route: SavedRoute) {
    const nextOrigin = getPlace(route.originId);
    const nextDest = getPlace(route.destId);
    if (!nextOrigin || !nextDest) return;
    setMode(route.mode);
    setOrigin(nextOrigin);
    setDestination(nextDest);
    setDurationEdited(false);
  }

  function applyCorridor(id: string) {
    const corridor = POPULAR_CORRIDORS.find((item) => item.id === id);
    if (!corridor) return;
    const nextOrigin = getPlace(corridor.originId);
    const nextDest = getPlace(corridor.destId);
    if (!nextOrigin || !nextDest) return;
    setMode(corridor.mode);
    setOrigin(nextOrigin);
    setDestination(nextDest);
    setDurationEdited(false);
    setPriority("shade");
  }

  function changeMode(next: TravelMode) {
    setMode(next);
    setOrigin((current) => (current ? adaptPlace(current, next) : current));
    setDestination((current) => (current ? adaptPlace(current, next) : current));
    setDurationEdited(false);
  }

  async function shareCard() {
    if (!result) return;
    setShareNote("");
    try {
      const blob = await renderShareCard(result, priority);
      const file = new File([blob], "sunseat-window.png", { type: "image/png" });
      const text = summaryText(result, priority);
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "SunSeat", text });
        setShareNote("Share sheet opened.");
        return;
      }
      downloadBlob(blob, "sunseat-window.png");
      setShareNote("Share card downloaded.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareNote("Could not share just now. Try Download PNG.");
    }
  }

  async function downloadCard() {
    if (!result) return;
    const blob = await renderShareCard(result, priority);
    downloadBlob(blob, "sunseat-window.png");
    setShareNote("PNG saved — 1080 × 1350.");
  }

  async function copySummary() {
    if (!result) return;
    await navigator.clipboard.writeText(summaryText(result, priority));
    setShareNote("Summary copied for WhatsApp.");
  }

  return (
    <div className="page">
      <header className="hero">
        <p className="eyebrow">Window seat, solved</p>
        <h1>SunSeat</h1>
        <p className="lede">
          Pick the shaded window, or the side that catches sunrise and sunset. Trains, buses, and flights — worked out from the sun’s real angle along your route.
        </p>
        <p className="credit">A Shenick Jain Product</p>
      </header>

      <div className="mode-switch" role="tablist" aria-label="Travel mode">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={mode === item.id ? "on" : ""}
            onClick={() => changeMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {result && (
        <a className="verdict-banner" href="#verdict">
          <span>Your window</span>
          <strong>{result.verdict.headline}</strong>
        </a>
      )}

      <section className="presets" aria-label="Popular Indian corridors">
        {POPULAR_CORRIDORS.map((corridor) => (
          <button key={corridor.id} type="button" onClick={() => applyCorridor(corridor.id)}>
            <strong>{corridor.title}</strong>
            <span>{corridor.detail}</span>
          </button>
        ))}
      </section>

      <section className="panel form-panel">
        {mode === "train" && (
          <label className="service-search">
            Train number or name
            <input
              value={serviceQuery}
              placeholder="12621, Tamil Nadu Express, 52453"
              onChange={(event) => setServiceQuery(event.target.value)}
            />
            {serviceHits.length > 0 && (
              <ul className="suggest static">
                {serviceHits.map((service) => (
                  <li key={service.id}>
                    <button
                      type="button"
                      onClick={() => {
                        const nextOrigin = getPlace(service.originId);
                        const nextDest = getPlace(service.destId);
                        if (!nextOrigin || !nextDest) return;
                        setOrigin(nextOrigin);
                        setDestination(nextDest);
                        setDurationMin(clampDuration(service.durationMin));
                        setDurationEdited(true);
                        setServiceQuery(`${service.code} · ${service.name}`);
                      }}
                    >
                      <strong>
                        {service.code} · {service.name}
                      </strong>
                      <span>Typical duration estimate, not a live timetable</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </label>
        )}

        <div className="route-row">
          <PlaceField
            label="From"
            mode={mode}
            value={origin}
            placeholder="City, station, airport, or code"
            onChange={setOrigin}
          />
          <button
            type="button"
            className="swap"
            aria-label="Swap origin and destination"
            onClick={() => {
              setOrigin(destination);
              setDestination(origin);
              setDurationEdited(false);
            }}
          >
            Swap
          </button>
          <PlaceField
            label="To"
            mode={mode}
            value={destination}
            placeholder="City, station, airport, or code"
            onChange={setDestination}
          />
        </div>

        <div className="when-row">
          <label>
            Date
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Departure
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
          <label>
            Duration (min)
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
          {origin ? `Times use ${origin.city} local time (${origin.tz.replace("_", " ")}).` : "Choose a route."}{" "}
          {distanceKm > 0 ? `About ${Math.round(distanceKm)} km · ${formatDuration(activeDuration)}.` : ""}
          {durationEdited ? " Duration edited." : " Duration estimated from distance."}
        </p>

        <div className="chip-row">
          <button
            type="button"
            onClick={() => {
              setOrigin(destination);
              setDestination(origin);
              setDurationEdited(false);
            }}
          >
            Reverse journey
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
              {isFavourite(mode, origin.id, destination.id) ? "Unfavourite route" : "Favourite route"}
            </button>
          )}
        </div>

        {(recent.length > 0 || favourites.length > 0) && (
          <div className="saved-routes">
            {favourites.length > 0 && (
              <div>
                <p className="hint">Favourite routes</p>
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
                <p className="hint">Recent searches</p>
                <div className="chip-row">
                  {recent.map((route) => (
                    <button key={route.id} type="button" onClick={() => applySaved(route)}>
                      {route.originLabel} → {route.destLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="priority" role="group" aria-label="Seat priority">
          <button type="button" className={priority === "shade" ? "on" : ""} onClick={() => setPriority("shade")}>
            Max Shade (Coolest)
          </button>
          <button type="button" className={priority === "views" ? "on" : ""} onClick={() => setPriority("views")}>
            Best Sun Views
          </button>
        </div>
        <p className="note">{modeNote(mode)}</p>
      </section>

      {!result && (
        <section className="panel empty">
          <h2>
            {!origin || !destination
              ? "Choose two places"
              : origin.id === destination.id || (origin.lat === destination.lat && origin.lon === destination.lon)
                ? "Choose two different places"
                : !origin.modes.includes(mode) || !destination.modes.includes(mode)
                  ? "That route is not available for this travel mode"
                  : !scheduleValid
                    ? "Choose a departure date and time"
                    : "Choose two different places"}
          </h2>
          <p>Search a city, railway station code, airport code, or train number. Popular corridors above fill this in with one tap.</p>
        </section>
      )}

      {result && live && (
        <div className="results-wrap">
          <div className="mode-switch result-tabs" role="tablist" aria-label="Result sections">
            {(
              [
                ["verdict", "Verdict"],
                ["seats", "Seats"],
                ["tools", "Plan tools"],
              ] as [ResultTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "on" : ""}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "verdict" && (
            <div className="results">
              <section className="verdict panel" id="verdict">
                <p className="eyebrow">Your window</p>
                <h2>{result.verdict.headline}</h2>
                <p>{result.verdict.detail}</p>
                <p className="confidence">{result.routeLabel}</p>
                {result.routeNotes.map((note) => (
                  <p key={note} className="hint">
                    {note}
                  </p>
                ))}
                {result.altitudeNote && <p className="hint">{result.altitudeNote}</p>}
                <div className="bars">
                  <ShadeBar
                    label="Left estimated shade from direct sunlight"
                    value={result.leftShadePct}
                    active={result.verdict.side === "left"}
                  />
                  <ShadeBar
                    label="Right estimated shade from direct sunlight"
                    value={result.rightShadePct}
                    active={result.verdict.side === "right"}
                  />
                </div>
                <div className="stats triple">
                  <div>
                    <span>Daylight duration</span>
                    <strong>{Math.round(result.daylightMin)} min</strong>
                  </div>
                  <div>
                    <span>Nighttime duration</span>
                    <strong>{Math.round(result.nighttimeMin)} min</strong>
                  </div>
                  <div>
                    <span>Direct sunlight</span>
                    <strong>
                      L {Math.round(result.leftDirectSunMin)} · R {Math.round(result.rightDirectSunMin)} min
                    </strong>
                  </div>
                </div>
                <div className="stats">
                  <div>
                    <span>Harsh sun, left</span>
                    <strong>{Math.round(result.leftHarshMin)} min</strong>
                  </div>
                  <div>
                    <span>Harsh sun, right</span>
                    <strong>{Math.round(result.rightHarshMin)} min</strong>
                  </div>
                </div>
                {result.events.length > 0 ? (
                  <ul className="events">
                    {result.events.map((event) => (
                      <li key={`${event.kind}-${event.minutes}`}>
                        <strong>
                          {event.kind === "sunrise" ? "Sunrise" : "Sunset"} {event.timeLabel}
                        </strong>
                        <span>
                          {event.side === "left" || event.side === "right"
                            ? `${event.side} window`
                            : `sun ${event.side}`}{" "}
                          · near {event.placeLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="hint">No sunrise or sunset falls inside this journey.</p>
                )}
              </section>

              <section className="panel cabin-panel">
                <div className="cabin-head">
                  <div>
                    <p className="eyebrow">Cabin sun view</p>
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
                      aria-label={playing ? "Pause journey playback" : "Play journey playback"}
                      onClick={() => {
                        if (!result) return;
                        if (playing) {
                          setPlaying(false);
                          return;
                        }
                        if (scrub >= result.durationMin) {
                          scrubRef.current = 0;
                          setScrub(0);
                        }
                        setPlaying(true);
                      }}
                    >
                      {playing ? "Pause" : "Play"}
                    </button>
                    <span>
                      {formatClock(result.departureUtc, result.displayTz)} →{" "}
                      {formatClock(new Date(result.departureUtc.getTime() + result.durationMin * 60000), result.displayTz)}
                    </span>
                  </div>
                  <label className="scrub-label" htmlFor="journey-scrub">
                    Journey timeline
                  </label>
                  <input
                    id="journey-scrub"
                    type="range"
                    min={0}
                    max={result.durationMin}
                    step={1}
                    value={Math.round(scrub)}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setPlaying(false);
                      setScrub(next);
                    }}
                  />
                  <div className="strips" aria-hidden="true">
                    <Strip result={result} side="left" />
                    <Strip result={result} side="right" />
                  </div>
                  <div className="strip-legend">
                    <span>Left</span>
                    <span>Right</span>
                  </div>
                </div>
                <CabinView mode={mode} sample={live} />
                <dl className="readout">
                  <div>
                    <dt>Heading</dt>
                    <dd>{Math.round(live.heading)}°</dd>
                  </div>
                  <div>
                    <dt>Sun elevation</dt>
                    <dd>{live.apparentElevation.toFixed(1)}°</dd>
                  </div>
                  <div>
                    <dt>Sun azimuth</dt>
                    <dd>{Math.round(live.azimuth)}°</dd>
                  </div>
                  <div>
                    <dt>Left window</dt>
                    <dd>{live.leftShaded ? "No direct sun" : "In sun"}</dd>
                  </div>
                  <div>
                    <dt>Right window</dt>
                    <dd>{live.rightShaded ? "No direct sun" : "In sun"}</dd>
                  </div>
                </dl>
              </section>

              <section className="panel share-panel">
                <p className="eyebrow">Share the call</p>
                <h2>Send the window verdict</h2>
                <div className="share-actions">
                  <button type="button" className="primary" onClick={() => void shareCard()}>
                    Share
                  </button>
                  <button type="button" onClick={() => void downloadCard()}>
                    Download PNG
                  </button>
                  <button type="button" onClick={() => void copySummary()}>
                    Copy summary
                  </button>
                </div>
                {shareNote && <p className="hint">{shareNote}</p>}
              </section>
            </div>
          )}

          {tab === "seats" && <SeatMap mode={mode} preferredSide={result.verdict.side} />}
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
              onApplyTime={setTime}
            />
          )}
        </div>
      )}

      <footer>
        <p>SunSeat — A Shenick Jain Product • Free forever</p>
        <p>Solar angles use NOAA sun-position equations, computed on your device. No account, no paid API.</p>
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
      <div className="track">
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
