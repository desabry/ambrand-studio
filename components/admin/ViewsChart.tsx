"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "./i18n";

export type DayPoint = { day: string; views: number; visitors: number };

const fmtDate = (iso: string, locale: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso + "T00:00:00").toLocaleDateString(locale, opts);

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

// Daily page views: one series, 2px line over a faint area, crosshair tooltip
// that also lists visitors. A table view sits under the chart.
export function ViewsChart({ data, dimmed = false, metric = "views" }: { data: DayPoint[]; dimmed?: boolean; metric?: "views" | "visitors" }) {
  const { t, lang, locale } = useI18n();
  const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) => (lang === "ar" ? "\u2067" + fmtDate(iso, locale, opts) + "\u2069" : fmtDate(iso, locale, opts));
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const height = 240;
  const pad = { top: 12, right: 12, bottom: 28, left: 36 };

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { path, area, xs, ys, max, ticks } = useMemo(() => {
    const max = niceMax(Math.max(0, ...data.map((d) => d[metric])));
    const w = width - pad.left - pad.right;
    const h = height - pad.top - pad.bottom;
    const xs = data.map((_, i) => pad.left + (data.length <= 1 ? w / 2 : (i / (data.length - 1)) * w));
    const ys = data.map((d) => pad.top + h - (d[metric] / max) * h);
    const path = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join("");
    const area = path + `L${xs[xs.length - 1]?.toFixed(1)},${pad.top + h}L${xs[0]?.toFixed(1)},${pad.top + h}Z`;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ v: Math.round(max * t), y: pad.top + h - t * h }));
    return { path, area, xs, ys, max, ticks };
  }, [data, metric, width, pad.left, pad.right, pad.top, pad.bottom]);

  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(width / 90))));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    let best = 0;
    xs.forEach((px, i) => { if (Math.abs(px - x) < Math.abs(xs[best] - x)) best = i; });
    setHover(best);
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  }

  const hd = hover != null ? data[hover] : null;
  const tipLeft = hover != null ? Math.min(Math.max(xs[hover] - 70, 0), width - 140) : 0;

  return (
    <div>
      <div ref={wrap} dir="ltr" className={"relative w-full min-w-0 transition-opacity " + (dimmed ? "opacity-50" : "")} style={{ minHeight: height }}>
        {width > 0 && (<>
        <svg
          width={width} height={height} role="img" tabIndex={0}
          aria-label={`${t(metric === "views" ? "Page views" : "Visitors")}: ${data.length}, max ${Math.max(0, ...data.map((d) => d[metric]))}`}
          onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}
          className="block touch-pan-y rounded-lg outline-offset-4"
        >
          {ticks.map((t) => (
            <g key={t.y}>
              <line x1={pad.left} x2={width - pad.right} y1={t.y} y2={t.y} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.left - 8} y={t.y + 4} textAnchor="end" fontSize={12} fill="var(--faint)">{t.v}</text>
            </g>
          ))}
          {data.map((d, i) =>
            (i % labelEvery === 0 && data.length - 1 - i >= labelEvery * 0.85) || i === data.length - 1 ? (
              <text key={d.day} x={xs[i]} y={height - 8} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize={12} fill="var(--faint)">
                {fmtDay(d.day, { day: "numeric", month: "short" })}
              </text>
            ) : null
          )}
          {max > 0 && <path d={area} fill="var(--chart)" opacity={0.05} />}
          <path d={path} fill="none" stroke="var(--chart)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover == null && data.length > 0 && <circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={5} fill="var(--accent)" stroke="var(--panel)" strokeWidth={2} />}
          {hover != null && (
            <g>
              <line x1={xs[hover]} x2={xs[hover]} y1={pad.top} y2={height - pad.bottom} stroke="var(--line-strong)" strokeWidth={1} />
              <circle cx={xs[hover]} cy={ys[hover]} r={5} fill="var(--accent)" stroke="var(--panel)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hd && (
          <div className="pointer-events-none absolute top-0 w-[140px] rounded-xl border border-line bg-panel px-3 py-2 text-[12px] shadow-lg" style={{ left: tipLeft }}>
            <p className="text-faint">{fmtDay(hd.day, { weekday: "short", day: "numeric", month: "short" })}</p>
            <p className="mt-1 flex items-center gap-2"><span className="h-[2px] w-3 rounded bg-[var(--chart)]" /><b className="text-[14px]">{hd.views}</b><span className="text-muted">{t("views")}</span></p>
            <p className="mt-0.5 pl-5"><b>{hd.visitors}</b> <span className="text-muted">{t("visitors")}</span></p>
          </div>
        )}
        </>)}
      </div>
      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer text-muted hover:text-ink">{t("Show as table")}</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-line">
          <table className="w-full text-start">
            <thead className="sticky top-0 bg-panel-2 text-muted"><tr><th className="px-3 py-2 font-medium">{t("Day")}</th><th className="px-3 py-2 text-end font-medium">{t("Views")}</th><th className="px-3 py-2 text-end font-medium">{t("Visitors")}</th></tr></thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day} className="border-t border-line"><td className="px-3 py-1.5">{fmtDay(d.day, { day: "numeric", month: "short", year: "numeric" })}</td><td className="px-3 py-1.5 text-end">{d.views}</td><td className="px-3 py-1.5 text-end">{d.visitors}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
