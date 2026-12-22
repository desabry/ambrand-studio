"use client";

import { useEffect, useState } from "react";
import { ImagePlus, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { Button, Card, Field, inputCls, useToast } from "@/components/admin/ui";

const DEF: Record<string, string> = {
  "ui.loader.on": "1", "ui.loader.name": "ambrand®", "ui.loader.secs": "2.5", "ui.loader.bg": "#DA1F26", "ui.loader.fg": "#F1F1F2",
  "ui.reveal.on": "1", "ui.reveal.fgimg": "", "ui.reveal.bgimg": "", "ui.reveal.mask": "", "ui.reveal.size": "240",
  "ui.reveal.overlay": "#F1F1F2", "ui.reveal.overlayop": "100", "ui.reveal.color": "#010101",
  "ui.site.icon": "",
  "ui.hero.mode": "none", "ui.hero.color": "#010101", "ui.hero.image": "", "ui.hero.video": "",
  "ui.hero.f3d.src": "", "ui.hero.f3d.depth": "", "ui.hero.f3d.str": "50", "ui.hero.f3d.inv": "0",
  "ui.trans.on": "1", "ui.trans.style": "stacked", "ui.trans.secs": "0.8", "ui.trans.color": "#010101", "ui.trans.accent": "#DA1F26", "ui.trans.dir": "up", "ui.trans.text": "", "ui.trans.textcolor": "#F1F1F2",
};
type Pick = "ui.hero.f3d.src" | "ui.hero.f3d.depth" | "ui.hero.image" | "ui.hero.video" | "ui.site.icon" | "ui.reveal.fgimg" | "ui.reveal.bgimg" | "ui.reveal.mask";
const HEX = /^#[0-9A-Fa-f]{6}$/;

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-line px-4 py-3">
      <span><span className="block text-[14px] font-medium">{label}</span><span className="block text-[12px] text-faint">{hint}</span></span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#DA1F26]" />
    </label>
  );
}

function Colour({ label, value, set, error }: { label: string; value: string; set: (v: string) => void; error?: string }) {
  const { t } = useI18n();
  return (
    <Field label={label} error={error}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={t("{x}: colour picker", { x: label })} value={HEX.test(value) ? value : "#000000"} onChange={(e) => set(e.target.value.toUpperCase())} className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-panel p-1" />
        <input value={value} onChange={(e) => set(e.target.value)} dir="ltr" maxLength={7} className={inputCls + " h-11 font-mono uppercase"} />
      </div>
    </Field>
  );
}

export default function AppearancePage() {
  const { t } = useI18n();
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [v, setV] = useState<Record<string, string>>(DEF);
  const [saved, setSaved] = useState<Record<string, string>>(DEF);
  const [loaded, setLoaded] = useState(false);
  const [picker, setPicker] = useState<Pick | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    supabase.from("site_content").select("key,en").like("key", "ui.%").then(({ data }) => {
      const m = { ...DEF };
      (data || []).forEach((r: { key: string; en: string | null }) => { if (r.key in m && r.en != null) m[r.key] = r.en; });
      setV(m); setSaved(m); setLoaded(true);
    });
  }, [isOwner, supabase]);

  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  const on = (k: string) => v[k] !== "0";
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    (["ui.hero.color", "ui.loader.bg", "ui.loader.fg", "ui.reveal.overlay", "ui.reveal.color", "ui.trans.color", "ui.trans.accent", "ui.trans.textcolor"] as const).forEach((k) => { if (!HEX.test(v[k])) errs[k] = t("Use a colour like #DA1F26."); });
    if (v["ui.hero.mode"] === "image" && !v["ui.hero.image"]) errs["ui.hero.image"] = t("Choose an image, or pick another background type.");
    if (v["ui.hero.mode"] === "video" && !v["ui.hero.video"]) errs["ui.hero.video"] = t("Choose a video, or pick another background type.");
    if (v["ui.hero.mode"] === "3d" && !v["ui.hero.f3d.src"]) errs["ui.hero.f3d.src"] = t("Choose a photo or video, or pick another background type.");
    const secs = parseFloat(v["ui.loader.secs"]);
    if (!(secs >= 1 && secs <= 8)) errs["ui.loader.secs"] = t("Choose between 1 and 8 seconds.");
    const tsecs = parseFloat(v["ui.trans.secs"]);
    if (!(tsecs >= 0.2 && tsecs <= 2)) errs["ui.trans.secs"] = t("Choose between 0.2 and 2 seconds.");
    if (v["ui.trans.text"].length > 30 || /[<>"]/.test(v["ui.trans.text"])) errs["ui.trans.text"] = t("Use up to 30 characters, without < > or quotes.");
    if (!v["ui.loader.name"].trim() || v["ui.loader.name"].length > 30 || /[<>"]/.test(v["ui.loader.name"])) errs["ui.loader.name"] = t("Use 1 to 30 characters, without < > or quotes.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const rows = Object.keys(DEF).filter((k) => v[k] !== "" ).map((k) => ({ key: k, en: k === "ui.loader.secs" ? String(secs) : k === "ui.trans.secs" ? String(tsecs) : v[k].trim() }));
    const empty = Object.keys(DEF).filter((k) => v[k] === "");
    let err = "";
    const a = await supabase.from("site_content").upsert(rows, { onConflict: "key" });
    if (a.error) err = a.error.message;
    if (!err && empty.length) { const d = await supabase.from("site_content").delete().in("key", empty); if (d.error) err = d.error.message; }
    setSaving(false);
    if (err) { toast("error", err); return; }
    setSaved(v);
    toast("ok", t("Saved. The home page uses it on the next visit."));
  }

  async function reset() {
    setSaving(true);
    const d = await supabase.from("site_content").delete().like("key", "ui.%");
    setSaving(false);
    if (d.error) { toast("error", d.error.message); return; }
    setV(DEF); setSaved(DEF); setErrors({});
    toast("ok", t("Back to the default look."));
  }

  if (profile && !isOwner) return <Shell title={t("Appearance")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Appearance is managed by the studio owner.")}</div></Shell>;

  const inp = inputCls + " h-11";
  const imgBox = (k: Pick, label: string, hint: string) => (
    <div className="grid content-start gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex items-center gap-3">
        <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-panel-2">
          {v[k] ? <Thumb url={v[k]} className="h-full w-full object-contain" /> : <span className="grid h-full w-full place-items-center text-faint"><ImagePlus size={20} /></span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setPicker(k)}>{v[k] ? t("Change") : t("Choose image")}</Button>
          {v[k] && <Button size="sm" variant="ghost" onClick={() => set(k, "")}>{t("Remove")}</Button>}
        </div>
      </div>
      <span className="text-[12px] text-faint">{hint}</span>
    </div>
  );

  return (
    <Shell title={t("Appearance")} actions={<Button variant="primary" size="sm" className="h-10" onClick={(e) => save(e as unknown as React.FormEvent)} disabled={!dirty || saving}>{saving ? t("Saving…") : t("Save changes")}</Button>}>
      <form onSubmit={save} noValidate className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">{t("Control the home page effects. Changes appear on visitors' next visit. Nothing here changes your content.")}</p>
        {!loaded ? <div className="h-40 animate-pulse rounded-3xl bg-panel" /> : (<>
          <Card title={t("Loading screen")} description={t("Shown once per visit: your name, a progress line and a 0 to 100 counter, then the screen folds away.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Toggle label={t("Show the loading screen")} hint={t("Turn off to open the site straight away.")} on={on("ui.loader.on")} set={(b) => set("ui.loader.on", b ? "1" : "0")} /></div>
              <Field label={t("Brand name")} hint={t("Up to 30 characters.")} error={errors["ui.loader.name"]}><input dir="auto" value={v["ui.loader.name"]} onChange={(e) => set("ui.loader.name", e.target.value)} maxLength={30} className={inp} /></Field>
              <Field label={t("Duration (seconds)")} hint={t("1 to 8.")} error={errors["ui.loader.secs"]}><input type="number" min={1} max={8} step={0.5} value={v["ui.loader.secs"]} onChange={(e) => set("ui.loader.secs", e.target.value)} className={inp} /></Field>
              <Colour label={t("Background colour")} value={v["ui.loader.bg"]} set={(x) => set("ui.loader.bg", x)} error={errors["ui.loader.bg"]} />
              <Colour label={t("Text colour")} value={v["ui.loader.fg"]} set={(x) => set("ui.loader.fg", x)} error={errors["ui.loader.fg"]} />
            </div>
          </Card>

          <Card title={t("Home hero cursor reveal")} description={t("The top of the home page is covered by a layer. A cut-out follows the cursor and shows what is under it.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Toggle label={t("Turn on the cursor reveal")} hint={t("On phones it follows your finger while you touch the area.")} on={on("ui.reveal.on")} set={(b) => set("ui.reveal.on", b ? "1" : "0")} /></div>
              {imgBox("ui.reveal.fgimg", t("Cover image (optional)"), t("Sits on top. Leave empty for a plain colour cover."))}
              {imgBox("ui.reveal.bgimg", t("Revealed image (optional)"), t("Shows inside the cut-out. Leave empty to use the colour below."))}
              <Colour label={t("Cover colour")} value={v["ui.reveal.overlay"]} set={(x) => set("ui.reveal.overlay", x)} error={errors["ui.reveal.overlay"]} />
              <Field label={t("Cover colour strength: {n}%", { n: v["ui.reveal.overlayop"] })} hint={t("100% hides the cover image. Lower to let it show through.")}><input type="range" min={0} max={100} value={v["ui.reveal.overlayop"]} onChange={(e) => set("ui.reveal.overlayop", e.target.value)} className="h-11 w-full accent-[#DA1F26]" /></Field>
              <Colour label={t("Revealed colour")} value={v["ui.reveal.color"]} set={(x) => set("ui.reveal.color", x)} error={errors["ui.reveal.color"]} />
              <Field label={t("Cut-out size: {n} px", { n: v["ui.reveal.size"] })}><input type="range" min={40} max={600} step={10} value={v["ui.reveal.size"]} onChange={(e) => set("ui.reveal.size", e.target.value)} className="h-11 w-full accent-[#DA1F26]" /></Field>
              {imgBox("ui.reveal.mask", t("Cut-out shape (optional)"), t("A PNG with a transparent background. Leave empty for a circle."))}
            </div>
          </Card>

          <Card title={t("Page transition")} description={t("The animation that plays when a visitor moves from one page to another.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Toggle label={t("Use page transitions")} hint={t("Turn off for instant page changes.")} on={on("ui.trans.on")} set={(b) => set("ui.trans.on", b ? "1" : "0")} /></div>
              <Field label={t("Style")}>
                <select value={v["ui.trans.style"]} onChange={(e) => set("ui.trans.style", e.target.value)} className={inp}>
                  <option value="stacked">{t("Stacked (two colours)")}</option><option value="curtain">{t("Curtain")}</option><option value="fade">{t("Fade")}</option>
                  <option value="blinds">{t("Blinds")}</option><option value="circle">{t("Circle from the click")}</option><option value="split">{t("Split")}</option>
                </select>
              </Field>
              <Field label={t("Direction")} hint={t("Not used by Fade and Circle.")}>
                <select value={v["ui.trans.dir"]} onChange={(e) => set("ui.trans.dir", e.target.value)} className={inp}>
                  <option value="up">{t("Up")}</option><option value="down">{t("Down")}</option><option value="left">{t("Left")}</option><option value="right">{t("Right")}</option>
                </select>
              </Field>
              <Field label={t("Duration (seconds)")} hint={t("0.2 to 2.")} error={errors["ui.trans.secs"]}><input type="number" min={0.2} max={2} step={0.1} value={v["ui.trans.secs"]} onChange={(e) => set("ui.trans.secs", e.target.value)} className={inp} /></Field>
              <Colour label={t("Main colour")} value={v["ui.trans.color"]} set={(x) => set("ui.trans.color", x)} error={errors["ui.trans.color"]} />
              <Colour label={t("Second colour (Stacked only)")} value={v["ui.trans.accent"]} set={(x) => set("ui.trans.accent", x)} error={errors["ui.trans.accent"]} />
              <Field label={t("Text on the screen (optional)")} hint={t("Shown in the middle while pages change.")} error={errors["ui.trans.text"]}><input dir="auto" value={v["ui.trans.text"]} onChange={(e) => set("ui.trans.text", e.target.value)} maxLength={30} className={inp} /></Field>
              <Colour label={t("Text colour")} value={v["ui.trans.textcolor"]} set={(x) => set("ui.trans.textcolor", x)} error={errors["ui.trans.textcolor"]} />
            </div>
          </Card>

          <Card title={t("Home page background")} description={t("Behind the first screen of the home page. A photo or video gets a light dark layer so the text stays readable. When a background is set, the cursor reveal is paused.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Background type")}>
                <select value={v["ui.hero.mode"]} onChange={(e) => set("ui.hero.mode", e.target.value)} className={inp}>
                  <option value="none">{t("Default (plain, with cursor reveal)")}</option><option value="color">{t("Colour")}</option><option value="image">{t("Image")}</option><option value="video">{t("Video")}</option><option value="3d">{t("3D depth effect (follows the cursor)")}</option>
                </select>
              </Field>
              {v["ui.hero.mode"] === "color" && <Colour label={t("Background colour")} value={v["ui.hero.color"]} set={(x) => set("ui.hero.color", x)} error={errors["ui.hero.color"]} />}
              {v["ui.hero.mode"] === "image" && <div>{imgBox("ui.hero.image", t("Background image"), t("A wide image, 1920 x 1080 px or larger."))}{errors["ui.hero.image"] && <p className="mt-1 text-[12px] font-medium text-danger">{errors["ui.hero.image"]}</p>}</div>}
              {v["ui.hero.mode"] === "3d" && (<>
                <div>{imgBox("ui.hero.f3d.src", t("Photo or video"), t("A photo, or an MP4/WebM video. Wide, 1920 x 1080 px or larger."))}{errors["ui.hero.f3d.src"] && <p className="mt-1 text-[12px] font-medium text-danger">{errors["ui.hero.f3d.src"]}</p>}</div>
                {imgBox("ui.hero.f3d.depth", t("Depth map (optional)"), t("A grey picture of the same size: white is near, black is far. Without it, brightness is used as depth, which looks softer."))}
                <Colour label={t("Behind the picture (hex)")} value={v["ui.hero.color"]} set={(x) => set("ui.hero.color", x)} error={errors["ui.hero.color"]} />
                <Field label={t("Strength: {n}", { n: v["ui.hero.f3d.str"] })} hint={t("How far the picture moves with the cursor.")}><input type="range" min={0} max={150} step={5} value={v["ui.hero.f3d.str"]} onChange={(e) => set("ui.hero.f3d.str", e.target.value)} className="h-11 w-full accent-[#DA1F26]" /></Field>
                <div className="sm:col-span-2"><Toggle label={t("Flip the depth")} hint={t("Turn on if near things look far and far things look near.")} on={v["ui.hero.f3d.inv"] === "1"} set={(b) => set("ui.hero.f3d.inv", b ? "1" : "0")} /></div>
              </>)}
              {v["ui.hero.mode"] === "video" && (
                <div className="grid content-start gap-2">
                  <span className="text-[13px] font-medium">{t("Background video")}</span>
                  <div className="flex items-center gap-3">
                    <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-panel-2">
                      {v["ui.hero.video"] ? <video src={v["ui.hero.video"]} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-faint"><ImagePlus size={20} /></span>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => setPicker("ui.hero.video")}>{v["ui.hero.video"] ? t("Change") : t("Choose video")}</Button>
                      {v["ui.hero.video"] && <Button size="sm" variant="ghost" onClick={() => set("ui.hero.video", "")}>{t("Remove")}</Button>}
                    </div>
                  </div>
                  <span className="text-[12px] text-faint">{t("MP4, up to 50 MB. It plays muted and loops. Short and compressed loads fastest.")}</span>
                  {errors["ui.hero.video"] && <p className="text-[12px] font-medium text-danger">{errors["ui.hero.video"]}</p>}
                </div>
              )}
            </div>
          </Card>

          <Card title={t("Site icon")} description={t("The small picture in browser tabs, bookmarks and on phones when the site is saved to the home screen.")}>
            {imgBox("ui.site.icon", t("Icon image"), t("Use a square PNG, at least 512 x 512 px. Leave empty to use the Ambrand icon. Browsers may take a while to refresh an old icon."))}
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" onClick={reset} disabled={saving}><RotateCcw size={16} />{t("Reset to the default look")}</Button>
            <Button type="submit" variant="primary" disabled={!dirty || saving}>{saving ? t("Saving…") : t("Save changes")}</Button>
          </div>
        </>)}
      </form>
      <MediaPicker open={!!picker} onClose={() => setPicker(null)} onPick={(u) => { if (picker) set(picker, u[0]); setPicker(null); }} />
    </Shell>
  );
}
