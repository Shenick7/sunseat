export type Locale = "en" | "hi" | "ta";

export const LOCALE_KEY = "sunseat.locale.v1";
export const LOCALES: { id: Locale; label: string; htmlLang: string }[] = [
  { id: "en", label: "English", htmlLang: "en" },
  { id: "hi", label: "हिन्दी", htmlLang: "hi" },
  { id: "ta", label: "தமிழ்", htmlLang: "ta" },
];

export function isLocale(value: string | null): value is Locale {
  return value === "en" || value === "hi" || value === "ta";
}

export function readLocale(): Locale {
  if (typeof localStorage === "undefined") return "en";
  const raw = localStorage.getItem(LOCALE_KEY);
  return isLocale(raw) ? raw : "en";
}

export function writeLocale(locale: Locale) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(LOCALE_KEY, locale);
}

export function applyLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  const match = LOCALES.find((item) => item.id === locale);
  document.documentElement.lang = match?.htmlLang ?? "en";
}
