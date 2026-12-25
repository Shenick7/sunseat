import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { searchPlaces } from "../lib/places";
import { loadTrainDb, trainDbLoaded, trainStationPlaces } from "../lib/trains";
import type { Place, TravelMode } from "../lib/types";

interface PlaceFieldProps {
  label: string;
  mode: TravelMode;
  value: Place | null;
  placeholder: string;
  onChange: (place: Place | null) => void;
}

export function PlaceField({ label, mode, value, placeholder, onChange }: PlaceFieldProps) {
  const { t } = useI18n();
  const id = useId();
  const [query, setQuery] = useState(value?.label ?? "");
  const [seenLabel, setSeenLabel] = useState(value?.label ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const [trainDbReady, setTrainDbReady] = useState(trainDbLoaded());
  const extra = mode === "train" && (trainDbReady || trainDbLoaded()) ? trainStationPlaces() : [];
  const results = searchPlaces(query, mode, 7, extra);
  const valueLabel = value?.label ?? "";

  if (valueLabel !== seenLabel) {
    setSeenLabel(valueLabel);
    setQuery(valueLabel);
  }

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function choose(place: Place) {
    onChange(place);
    setQuery(place.label);
    setOpen(false);
  }

  return (
    <div className="place-field" ref={boxRef}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open && Boolean(query.trim()) && results.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          open && results[active] ? `${id}-option-${results[active].id}` : undefined
        }
        onFocus={() => {
          setOpen(true);
          if (mode === "train" && !trainDbLoaded()) {
            void loadTrainDb().then(() => setTrainDbReady(true)).catch(() => undefined);
          }
        }}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            setQuery(valueRef.current?.label ?? "");
          }, 120);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(0);
          if (!event.target.value.trim()) onChange(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(results.length - 1, index + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(0, index - 1));
          } else if (event.key === "Enter" && results[active]) {
            event.preventDefault();
            choose(results[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && query.trim() && results.length === 0 && (
        <p className="hint place-miss" role="status">
          {t("placeNoMatch", { query: query.trim() })}
        </p>
      )}
      {open && query.trim() && results.length > 0 && (
        <ul className="suggest" role="listbox" id={`${id}-list`} aria-label={label}>
          {results.map((place, index) => (
            <li key={place.id} role="option" aria-selected={index === active}>
              <button
                type="button"
                id={`${id}-option-${place.id}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "active" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(place)}
              >
                <strong>{place.code ? `${place.code} · ${place.name}` : place.name}</strong>
                <span>
                  {place.kind === "city" ? place.region : place.city}
                  {place.country !== "India" ? ` · ${place.country}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
