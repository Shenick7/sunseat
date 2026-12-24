import { en, type MessageKey, type Messages } from "./en";
import { hi } from "./hi";
import { ta } from "./ta";
import type { Locale } from "../lib/locale";
import type { JourneyResult } from "../lib/journey";
import type { Priority, TravelMode, WindowSide } from "../lib/types";

export const DICTIONARIES: Record<Locale, Messages> = { en, hi, ta };

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const table = DICTIONARIES[locale] ?? en;
  let text = table[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export function dictionaryKeys(): MessageKey[] {
  return Object.keys(en) as MessageKey[];
}

export function assertCompleteDictionaries(): string[] {
  const keys = dictionaryKeys();
  const problems: string[] = [];
  for (const locale of ["hi", "ta"] as Locale[]) {
    const table = DICTIONARIES[locale];
    for (const key of keys) {
      const value = table[key];
      if (typeof value !== "string" || value.trim() === "") problems.push(`${locale}.${key} missing`);
    }
    for (const key of Object.keys(table)) {
      if (!keys.includes(key as MessageKey)) problems.push(`${locale}.${key} extra`);
    }
  }
  return problems;
}

function windowName(mode: TravelMode, side: WindowSide, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  if (mode === "flight") return side === "left" ? t("windowA") : t("windowF");
  return side === "left" ? t("windowLeft") : t("windowRight");
}

export function localizedVerdict(
  result: JourneyResult,
  priority: Priority,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): { headline: string; detail: string } {
  const nightish = result.samples.every((sample) => sample.klass === "night" || sample.klass === "twilight");
  if (nightish || result.daylightMin < 1) {
    return { headline: t("nightHeadline"), detail: t("nightDetail") };
  }

  if (priority === "views") {
    const viewEvent = result.events.find((event) => event.side === "left" || event.side === "right") ?? result.events[0];
    if (viewEvent && (viewEvent.side === "left" || viewEvent.side === "right")) {
      const event = viewEvent.kind === "sunrise" ? t("sunrise") : t("sunset");
      return {
        headline: t("pickCatch", { window: windowName(result.mode, viewEvent.side, t), event, time: viewEvent.timeLabel }),
        detail: t("catchDetail", { event, side: viewEvent.side === "left" ? t("left") : t("right"), place: viewEvent.placeLabel }),
      };
    }
    let leftView = 0;
    let rightView = 0;
    for (const sample of result.samples) {
      if (sample.klass === "left-sun" && sample.elevation < 35) leftView += sample.glare;
      if (sample.klass === "right-sun" && sample.elevation < 35) rightView += sample.glare;
    }
    if (leftView === 0 && rightView === 0) {
      const side: WindowSide = result.leftShadePct <= result.rightShadePct ? "left" : "right";
      return { headline: t("pickBright", { window: windowName(result.mode, side, t) }), detail: t("brightDetail") };
    }
    const side: WindowSide = leftView >= rightView ? "left" : "right";
    return { headline: t("pickViews", { window: windowName(result.mode, side, t) }), detail: t("viewsDetail") };
  }

  const gap = Math.abs(result.leftShadePct - result.rightShadePct);
  if (gap < 4) {
    const cooler: WindowSide = result.leftShadePct >= result.rightShadePct ? "left" : "right";
    return {
      headline: t("eitherClose", { window: windowName(result.mode, cooler, t) }),
      detail: t("shadePhrase", { left: Math.round(result.leftShadePct), right: Math.round(result.rightShadePct) }),
    };
  }
  const side: WindowSide = result.leftShadePct > result.rightShadePct ? "left" : "right";
  const shade = side === "left" ? result.leftShadePct : result.rightShadePct;
  return {
    headline: t("shadeHeadline", { window: windowName(result.mode, side, t), pct: Math.round(shade) }),
    detail: side === "left" ? t("shadeDetailLeft") : t("shadeDetailRight"),
  };
}

export type { MessageKey, Messages };
