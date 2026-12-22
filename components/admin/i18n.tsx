"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { lookup } from "@/lib/adminAr";

export type UiLang = "en" | "ar";
type Vars = Record<string, string | number>;
type I18n = {
  lang: UiLang;
  setLang: (l: UiLang) => void;
  /** Looks up the English text in the Arabic dictionary. Falls back to English. */
  t: (en: string, vars?: Vars) => string;
  /** Locale for dates and numbers. Arabic keeps Latin digits. */
  locale: string;
};

export const LANG_KEY = "ambrand-admin-lang";
const Ctx = createContext<I18n>({ lang: "en", setLang: () => {}, t: (s) => s, locale: "en-GB" });
export const useI18n = () => useContext(Ctx);

function apply(l: UiLang) {
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setState] = useState<UiLang>("en");
  // The head script has already set <html lang>, so follow it.
  useEffect(() => { if (document.documentElement.lang === "ar") setState("ar"); }, []);

  const setLang = useCallback((l: UiLang) => {
    setState(l);
    apply(l);
    try { localStorage.setItem(LANG_KEY, l); } catch {}
  }, []);

  const t = useCallback((en: string, vars?: Vars) => lookup(lang, en, vars), [lang]);

  const value = useMemo(() => ({ lang, setLang, t, locale: lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB" }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function LangToggle({ className = "", onRail = false }: { className?: string; onRail?: boolean }) {
  const { lang, setLang } = useI18n();
  const next = lang === "ar" ? "en" : "ar";
  return (
    <button
      type="button" lang={next} onClick={() => setLang(next)}
      aria-label={next === "ar" ? "التبديل إلى العربية" : "Switch to English"}
      className={"grid h-10 min-w-10 place-items-center rounded-xl px-2 text-[14px] font-semibold transition-colors " + (onRail ? "text-rail-muted hover:bg-rail-hover hover:text-rail-ink " : "text-muted hover:bg-panel-2 hover:text-ink ") + className}
    >
      {next === "ar" ? "ع" : "EN"}
    </button>
  );
}
