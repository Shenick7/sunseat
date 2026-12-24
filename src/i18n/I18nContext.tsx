import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { applyLocale, readLocale, writeLocale, type Locale } from "../lib/locale";
import { translate, type MessageKey } from "./index";

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const initial = readLocale();
    applyLocale(initial);
    return initial;
  });

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale: (next) => {
        writeLocale(next);
        applyLocale(next);
        setLocaleState(next);
      },
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used within I18nProvider");
  return value;
}
