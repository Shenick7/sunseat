import type { JourneySample } from "../lib/journey";
import type { TravelMode } from "../lib/types";

interface CabinViewProps {
  mode: TravelMode;
  sample: JourneySample;
}

function windowFill(sample: JourneySample, side: "left" | "right"): string {
  const lit = side === "left" ? sample.klass === "left-sun" : sample.klass === "right-sun";
  if (sample.klass === "night") return "#243642";
  if (sample.klass === "twilight") return "#3d5360";
  if (lit) return sample.elevation < 28 ? "#f0b429" : "#f6d48a";
  if (sample.klass === "overhead") return "#d7e4ea";
  return "#8fb0bd";
}

export function CabinView({ mode, sample }: CabinViewProps) {
  const rel = sample.relativeAzimuth;
  const sunUp = sample.elevation > -0.833;
  const radius = 156;
  const rawX = 180 + Math.sin((rel * Math.PI) / 180) * radius;
  const rawY = 198 - Math.cos((rel * Math.PI) / 180) * radius;
  const sunX = Math.min(328, Math.max(32, rawX));
  const sunY = Math.min(352, Math.max(36, rawY));
  const night = sample.klass === "night" || sample.klass === "twilight";

  return (
    <div className={`cabin-stage ${night ? "is-night" : ""}`}>
      <svg viewBox="0 0 360 420" role="img" aria-label="Top-down cabin view with the sun position">
        <rect x="0" y="0" width="360" height="420" rx="28" fill={night ? "#15232c" : "#f7f1e6"} />
        {mode === "flight" ? <FlightBody sample={sample} /> : <CoachBody mode={mode} sample={sample} />}
        {sunUp && (
          <g>
            <line x1={sunX} y1={sunY} x2="180" y2="198" stroke="#f0b429" strokeOpacity="0.55" strokeWidth="2" />
            <circle cx={sunX} cy={sunY} r="15" fill="#f0b429" stroke="#9a5b08" strokeWidth="1.5" />
            <circle cx={sunX} cy={sunY} r="22" fill="none" stroke="#f0b429" strokeOpacity="0.45" />
          </g>
        )}
        {!sunUp && (
          <g>
            <circle cx="292" cy="58" r="12" fill="#d5dee3" />
            <circle cx="286" cy="54" r="10" fill={night ? "#15232c" : "#f7f1e6"} />
          </g>
        )}

        <text x="180" y="392" textAnchor="middle" fill={night ? "#d5dee3" : "#5c6b73"} fontSize="13" fontFamily="Inter, sans-serif">
          Direction of travel
        </text>
        <text x="42" y="214" textAnchor="middle" fill={night ? "#d5dee3" : "#1c2b33"} fontSize="13" fontFamily="Inter, sans-serif">
          {mode === "flight" ? "A" : "L"}
        </text>
        <text x="318" y="214" textAnchor="middle" fill={night ? "#d5dee3" : "#1c2b33"} fontSize="13" fontFamily="Inter, sans-serif">
          {mode === "flight" ? "F" : "R"}
        </text>
      </svg>
    </div>
  );
}

function CoachBody({ mode, sample }: { mode: TravelMode; sample: JourneySample }) {
  const left = windowFill(sample, "left");
  const right = windowFill(sample, "right");
  const rows = mode === "bus" ? 6 : 7;
  return (
    <g>
      <path d="M180 46 L196 78 L164 78 Z" fill="#1c2b33" />
      <rect x="108" y="78" width="144" height="292" rx="36" fill="#fffdf8" stroke="#1c2b33" strokeWidth="3" />
      <rect x="128" y="104" width="104" height="240" rx="18" fill="#f3eee4" />
      {Array.from({ length: rows }, (_, index) => {
        const y = 112 + index * (mode === "bus" ? 36 : 32);
        return (
          <g key={index}>
            <rect x="96" y={y} width="16" height="22" rx="3" fill={left} stroke="#1c2b33" strokeWidth="1.2" />
            <rect x="248" y={y} width="16" height="22" rx="3" fill={right} stroke="#1c2b33" strokeWidth="1.2" />
            {mode === "bus" ? (
              <>
                <rect x="136" y={y} width="36" height="18" rx="4" fill="#d9cbb6" />
                <rect x="188" y={y} width="36" height="18" rx="4" fill="#d9cbb6" />
              </>
            ) : (
              <>
                <rect x="134" y={y + 2} width="18" height="16" rx="3" fill="#cbbba4" />
                <rect x="156" y={y + 2} width="18" height="16" rx="3" fill="#cbbba4" />
                <rect x="186" y={y + 2} width="18" height="16" rx="3" fill="#cbbba4" />
                <rect x="208" y={y + 2} width="18" height="16" rx="3" fill="#cbbba4" />
              </>
            )}
          </g>
        );
      })}
      <rect x="168" y="108" width="24" height="228" rx="8" fill="#efe6d6" />
    </g>
  );
}

function FlightBody({ sample }: { sample: JourneySample }) {
  const left = windowFill(sample, "left");
  const right = windowFill(sample, "right");
  return (
    <g>
      <path d="M180 42 C196 70 204 92 204 118 L156 118 C156 92 164 70 180 42 Z" fill="#fffdf8" stroke="#1c2b33" strokeWidth="3" />
      <rect x="148" y="112" width="64" height="230" rx="32" fill="#fffdf8" stroke="#1c2b33" strokeWidth="3" />
      <path d="M148 188 L42 228 L48 248 L148 222 Z" fill="#e7eef1" stroke="#1c2b33" strokeWidth="2.5" />
      <path d="M212 188 L318 228 L312 248 L212 222 Z" fill="#e7eef1" stroke="#1c2b33" strokeWidth="2.5" />
      <path d="M156 330 L128 372 L148 372 L168 338 Z" fill="#e7eef1" stroke="#1c2b33" strokeWidth="2" />
      <path d="M204 330 L232 372 L212 372 L192 338 Z" fill="#e7eef1" stroke="#1c2b33" strokeWidth="2" />
      {Array.from({ length: 8 }, (_, index) => {
        const y = 128 + index * 22;
        return (
          <g key={index}>
            <rect x="140" y={y} width="10" height="12" rx="2" fill={left} stroke="#1c2b33" strokeWidth="1" />
            <rect x="210" y={y} width="10" height="12" rx="2" fill={right} stroke="#1c2b33" strokeWidth="1" />
            <rect x="158" y={y + 1} width="12" height="10" rx="2" fill="#d9cbb6" />
            <rect x="174" y={y + 1} width="12" height="10" rx="2" fill="#d9cbb6" />
            <rect x="190" y={y + 1} width="12" height="10" rx="2" fill="#d9cbb6" />
          </g>
        );
      })}
    </g>
  );
}
