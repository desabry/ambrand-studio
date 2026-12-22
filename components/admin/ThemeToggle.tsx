"use client";

import { useEffect, useState } from "react";
import { useI18n } from "./i18n";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ onRail = false }: { onRail?: boolean }) {
  const { t } = useI18n();
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("ambrand-admin-theme", next ? "dark" : "light"); } catch {}
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t(dark ? "Switch to light mode" : "Switch to dark mode")}
      className={"grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors " + (onRail ? "text-rail-muted hover:bg-rail-hover hover:text-rail-ink" : "text-muted hover:bg-panel-2 hover:text-ink")}
    >
      {dark ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
    </button>
  );
}
