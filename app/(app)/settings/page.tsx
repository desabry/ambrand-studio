"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AtSign, DatabaseBackup, Eye, EyeOff, KeyRound, Link2, ReceiptText, UserRound, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth, type Role } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, Field, inputCls, useToast } from "@/components/admin/ui";
import { useI18n } from "@/components/admin/i18n";
import { Avatar } from "@/components/admin/Avatar";
import { DocumentSettingsCard } from "@/components/documents/DocumentSettingsCard";
import { removeAvatarFile, uploadAvatar } from "@/lib/media";

const NETWORKS = [
  { key: "instagram", label: "Instagram", ph: "https://instagram.com/yourstudio" },
  { key: "behance", label: "Behance", ph: "https://behance.net/yourstudio" },
  { key: "linkedin", label: "LinkedIn", ph: "https://linkedin.com/company/yourstudio" },
  { key: "facebook", label: "Facebook", ph: "https://facebook.com/yourstudio" },
] as const;

const CONTACTS = [
  { key: "email", label: "Email", ph: "hello@yourstudio.com", re: /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/, msg: "Enter a valid email address." },
  { key: "phone1", label: "Phone 1", ph: "+20 120 000 0000", re: /^\+?[0-9 ()-]{6,24}$/, msg: "Use digits, spaces, + or dashes (6 to 24 characters)." },
  { key: "phone2", label: "Phone 2", ph: "+20 150 000 0000", re: /^\+?[0-9 ()-]{6,24}$/, msg: "Use digits, spaces, + or dashes (6 to 24 characters)." },
] as const;

type Person = { id: string; email: string | null; full_name: string | null; role: Role; created_at: string | null };
const ROLES: { key: Role; label: string; hint: string }[] = [
  { key: "owner", label: "Owner", hint: "Full control" },
  { key: "designer", label: "Designer", hint: "Drafts projects, uploads media" },
  { key: "finance", label: "Finance", hint: "Quotations and invoices" },
  { key: "pending", label: "No access", hint: "Signed up, not approved" },
];

const SECTIONS = [
  { id: "profile", label: "Your profile", icon: UserRound, owner: false },
  { id: "links", label: "Social links", icon: Link2, owner: true },
  { id: "contact", label: "Contact details", icon: AtSign, owner: true },
  { id: "documents", label: "Quotations and invoices", icon: ReceiptText, owner: true },
  { id: "password", label: "Password", icon: KeyRound, owner: false },
  { id: "team", label: "Team and access", icon: Users, owner: true },
  { id: "backup", label: "Backup", icon: DatabaseBackup, owner: true },
];

export default function SettingsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t } = useI18n();
  const { profile, session, setAvatar } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const isOwner = profile?.role === "owner";
  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ next: "", again: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [linksSaved, setLinksSaved] = useState<Record<string, string> | null>(null);
  const [linkErr, setLinkErr] = useState<Record<string, string>>({});
  const [savingLinks, setSavingLinks] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => { setName(profile?.full_name ?? ""); }, [profile]);

  const loadPeople = useCallback(async () => {
    const { data, error } = await supabase.from("profiles").select("id,email,full_name,role,created_at").order("created_at", { ascending: true });
    if (error) { toast("error", error.message); setPeople([]); return; }
    setPeople((data as Person[]) ?? []);
  }, [supabase, toast]);
  useEffect(() => { if (isOwner) loadPeople(); }, [isOwner, loadPeople]);

  async function changePhoto(file: File | undefined) {
    if (!file || !session) return;
    setPhotoBusy(true);
    try {
      const old = profile?.avatar_url;
      const url = await uploadAvatar(file, session.user.id);
      const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", session.user.id);
      if (error) throw new Error(error.message);
      setAvatar(url);
      removeAvatarFile(old);
      toast("ok", t("Photo updated."));
    } catch (e) {
      toast("error", e instanceof Error ? e.message : t("Couldn't update the photo."));
    }
    setPhotoBusy(false);
  }

  async function removePhoto() {
    if (!session) return;
    setPhotoBusy(true);
    const old = profile?.avatar_url;
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", session.user.id);
    setPhotoBusy(false);
    if (error) { toast("error", error.message); return; }
    setAvatar(null);
    removeAvatarFile(old);
    toast("ok", t("Photo removed."));
  }

  const [contact, setContact] = useState<Record<string, string>>({});
  const [contactSaved, setContactSaved] = useState<Record<string, string> | null>(null);
  const [contactErr, setContactErr] = useState<Record<string, string>>({});
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    supabase.from("site_content").select("key,en").like("key", "contact.%").then(({ data }) => {
      const m: Record<string, string> = {};
      (data || []).forEach((r: { key: string; en: string | null }) => { m[r.key.slice(8)] = r.en ?? ""; });
      setContact(m); setContactSaved(m);
    });
  }, [isOwner, supabase]);

  async function saveContact(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    CONTACTS.forEach(({ key, re, msg }) => { const v = (contact[key] ?? "").trim(); if (v && !re.test(v)) errs[key] = msg; });
    setContactErr(errs);
    if (Object.keys(errs).length) return;
    setSavingContact(true);
    const up = CONTACTS.filter(({ key }) => (contact[key] ?? "").trim()).map(({ key }) => ({ key: `contact.${key}`, en: contact[key].trim(), ar: null }));
    const del = CONTACTS.filter(({ key }) => !(contact[key] ?? "").trim()).map(({ key }) => `contact.${key}`);
    let err = "";
    if (up.length) { const r = await supabase.from("site_content").upsert(up, { onConflict: "key" }); if (r.error) err = r.error.message; }
    if (!err && del.length) { const r = await supabase.from("site_content").delete().in("key", del); if (r.error) err = r.error.message; }
    setSavingContact(false);
    if (err) { toast("error", err); return; }
    const clean = Object.fromEntries(CONTACTS.map(({ key }) => [key, (contact[key] ?? "").trim()]));
    setContact(clean); setContactSaved(clean);
    toast("ok", t("Contact details saved. The site shows them on the next page load."));
  }

  useEffect(() => {
    if (!isOwner) return;
    supabase.from("site_content").select("key,en").like("key", "link.%").then(({ data }) => {
      const m: Record<string, string> = {};
      (data || []).forEach((r: { key: string; en: string | null }) => { m[r.key.slice(5)] = r.en ?? ""; });
      setLinks(m); setLinksSaved(m);
    });
  }, [isOwner, supabase]);

  async function saveLinks(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    NETWORKS.forEach(({ key }) => { const v = (links[key] ?? "").trim(); if (v && !/^https:\/\/\S+$/.test(v)) errs[key] = "Use a full link starting with https://"; });
    setLinkErr(errs);
    if (Object.keys(errs).length) return;
    setSavingLinks(true);
    const up = NETWORKS.filter(({ key }) => (links[key] ?? "").trim()).map(({ key }) => ({ key: `link.${key}`, en: links[key].trim(), ar: null }));
    const del = NETWORKS.filter(({ key }) => !(links[key] ?? "").trim()).map(({ key }) => `link.${key}`);
    let err = "";
    if (up.length) { const r = await supabase.from("site_content").upsert(up, { onConflict: "key" }); if (r.error) err = r.error.message; }
    if (!err && del.length) { const r = await supabase.from("site_content").delete().in("key", del); if (r.error) err = r.error.message; }
    setSavingLinks(false);
    if (err) { toast("error", err); return; }
    const clean = Object.fromEntries(NETWORKS.map(({ key }) => [key, (links[key] ?? "").trim()]));
    setLinks(clean); setLinksSaved(clean);
    toast("ok", t("Links saved. The footer shows them on the next page load."));
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setSavingName(true);
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() || null }).eq("id", session.user.id);
    setSavingName(false);
    if (error) toast("error", error.message); else toast("ok", t("Name saved. It shows after you reload."));
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr("");
    if (pw.next.length < 8) return setPwErr(t("Use at least 8 characters."));
    if (pw.next !== pw.again) return setPwErr(t("The two passwords don't match."));
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    setSavingPw(false);
    if (error) return setPwErr(error.message);
    setPw({ next: "", again: "" });
    toast("ok", t("Password changed."));
  }

  async function changeRole(p: Person, role: Role) {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", p.id);
    if (error) { toast("error", error.message); return; }
    setPeople((xs) => (xs || []).map((x) => (x.id === p.id ? { ...x, role } : x)));
    toast("ok", t("{x} is now {role}.", { x: p.email ?? t("User"), role: t(ROLES.find((r) => r.key === role)?.label ?? "") }));
  }

  const inp = inputCls + " h-11";
  async function downloadBackup() {
    setBackingUp(true);
    try {
      const tables = ["projects", "packages", "team_members", "testimonials", "faqs", "logo_items", "company_profile", "site_content", "messages", "profiles", "activity_log", "page_views", "logos", "clients", "articles", "invoices", "documents", "document_settings"];
      const out: Record<string, unknown> = { exported_at: new Date().toISOString(), note: "Images and files stay in the Supabase 'uploads' bucket; their links are inside the rows." };
      const problems: string[] = [];
      for (const t of tables) {
        const { data, error } = await supabase.from(t).select("*");
        if (error) { problems.push(t + ": " + error.message); out[t] = []; } else out[t] = data ?? [];
      }
      if (problems.length) out.problems = problems;
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "ambrand-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      if (problems.length) toast("error", t("Backup saved, but some tables could not be read.")); else toast("ok", t("Backup downloaded."));
    } catch (e) {
      toast("error", "Backup failed: " + (e instanceof Error ? e.message : "unknown error"));
    } finally { setBackingUp(false); }
  }

  return (
    <Shell title={t("Settings")}>
      <div className="mx-auto grid min-w-0 max-w-[1120px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={t("Settings sections")} className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto lg:grid">
            {SECTIONS.filter((x) => isOwner || !x.owner).map(({ id, label, icon: Icon }) => (
              <li key={id} className="shrink-0">
                <a href={`#${id}`} className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-panel px-3 text-[14px] font-semibold text-muted transition-colors hover:bg-panel hover:text-ink lg:border-transparent lg:bg-transparent">
                  <Icon size={17} strokeWidth={1.9} aria-hidden="true" />{t(label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
        <Card id="profile" title={t("Your profile")} description={t("How you appear in the dashboard.")}>
          <div className="mb-5 flex items-center gap-4">
            <Avatar url={profile?.avatar_url} initials={(name || profile?.email || "A").slice(0, 2).toUpperCase()} name={name || profile?.email || ""} size={72} />
            <div>
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" onChange={(e) => { changePhoto(e.target.files?.[0]); e.target.value = ""; }} />
                <Button size="sm" variant="dark" disabled={photoBusy} onClick={() => fileRef.current?.click()}>{photoBusy ? t("Working…") : t(profile?.avatar_url ? "Change photo" : "Upload photo")}</Button>
                {profile?.avatar_url && <Button size="sm" variant="ghost" disabled={photoBusy} onClick={removePhoto}>{t("Remove")}</Button>}
              </div>
              <p className="mt-2 text-[13px] text-muted">{t("Square photos work best. We crop it to a circle.")}</p>
            </div>
          </div>
          <form onSubmit={saveName} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-4">
              <Field label={t("Email")}><input dir="ltr" value={profile?.email ?? ""} readOnly className={inp + " bg-panel-2 text-muted"} /></Field>
              <Field label={t("Display name")}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inp} /></Field>
            </div>
            <Button type="submit" variant="dark" disabled={savingName}>{savingName ? t("Saving…") : t("Save name")}</Button>
          </form>
        </Card>

        {isOwner && (
          <Card id="links" title={t("Social links")} description={t("Shown in the site footer. Leave a box empty to hide that link.")}>
            <form onSubmit={saveLinks} noValidate className="grid gap-4 sm:grid-cols-2">
              {NETWORKS.map(({ key, label, ph }) => (
                <Field key={key} label={t(label)} error={linkErr[key] && t(linkErr[key])}>
                  <input type="url" dir="ltr" inputMode="url" value={links[key] ?? ""} onChange={(e) => { setLinks({ ...links, [key]: e.target.value }); setLinkErr({ ...linkErr, [key]: "" }); }} placeholder={ph} disabled={linksSaved === null} className={inp + (linkErr[key] ? " !border-accent" : "")} />
                </Field>
              ))}
              <div className="sm:col-span-2"><Button type="submit" variant="dark" disabled={savingLinks || linksSaved === null}>{savingLinks ? t("Saving…") : t("Save links")}</Button></div>
            </form>
          </Card>
        )}

        {isOwner && (
          <Card id="contact" title={t("Contact details")} description={t("Used in the menu, contact section and footer on every page. Leave a box empty to keep the current one on the site.")}>
            <form onSubmit={saveContact} noValidate className="grid gap-4 sm:grid-cols-3">
              {CONTACTS.map(({ key, label, ph }) => (
                <Field key={key} label={t(label)} error={contactErr[key] && t(contactErr[key])}>
                  <input dir="ltr" value={contact[key] ?? ""} onChange={(e) => { setContact({ ...contact, [key]: e.target.value }); setContactErr({ ...contactErr, [key]: "" }); }} placeholder={ph} maxLength={120} disabled={contactSaved === null} className={inp + (contactErr[key] ? " !border-accent" : "")} />
                </Field>
              ))}
              <div className="sm:col-span-3"><Button type="submit" variant="dark" disabled={savingContact || contactSaved === null}>{savingContact ? t("Saving…") : t("Save contact details")}</Button></div>
            </form>
          </Card>
        )}

        {isOwner && <DocumentSettingsCard />}

        <Card id="password" title={t("Change password")} description={t("Use a long password you don't use anywhere else.")}>
          <form onSubmit={savePassword} noValidate className="grid max-w-md gap-4">
            <Field label={t("New password")}>
              <span className="relative">
                <input type={showPw ? "text" : "password"} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={inp + " pe-12"} />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={t(showPw ? "Hide password" : "Show password")} className="absolute end-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-muted hover:text-ink">{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </span>
            </Field>
            <Field label={t("Repeat new password")}><input type={showPw ? "text" : "password"} autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} className={inp} /></Field>
            {pwErr && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{pwErr}</p>}
            <div><Button type="submit" variant="dark" disabled={savingPw || !pw.next}>{savingPw ? t("Saving…") : t("Change password")}</Button></div>
          </form>
        </Card>

        {isOwner && (
          <Card id="team" title={t("Team and access")} description={t("New accounts can't see anything until you give them a role. Sign-ups are closed, so accounts are created in Supabase Authentication.")}>
            {!people ? <div className="h-24 animate-pulse rounded-2xl bg-panel-2" /> : (
              <ul className="divide-y divide-line">
                {people.map((p) => {
                  const me = p.id === session?.user.id;
                  return (
                    <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar url={me ? profile?.avatar_url : null} initials={(p.full_name || p.email || "A").slice(0, 2).toUpperCase()} name={p.full_name || p.email || ""} size={40} />
                        <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium">{p.full_name || p.email}{me && <span className="ms-2 rounded-md border border-line px-1.5 py-0.5 text-[11px] font-semibold text-muted">{t("You")}</span>}</p>
                        {p.full_name && <p className="truncate text-[13px] text-muted">{p.email}</p>}
                        </div>
                      </div>
                      <label className="shrink-0">
                        <span className="sr-only">{t("Role for {x}", { x: p.email ?? "" })}</span>
                        <select value={p.role} disabled={me} onChange={(e) => changeRole(p, e.target.value as Role)} className={inputCls + " h-10 min-w-[200px] disabled:opacity-60"} title={me ? t("You can't change your own role") : undefined}>
                          {ROLES.map((r) => <option key={r.key} value={r.key}>{t(r.label)} ({t(r.hint)})</option>)}
                        </select>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
        {isOwner && (
          <Card id="backup" title={t("Backup")} description={t("Downloads all site data (projects, packages, team, reviews, texts, messages, quotations, invoices, accounts) as one JSON file. Keep it somewhere safe, it includes account emails and payment details.")}>
            <div><Button type="button" variant="dark" disabled={backingUp} onClick={downloadBackup}>{backingUp ? t("Preparing…") : t("Download backup")}</Button></div>
          </Card>
        )}
        </div>
      </div>
    </Shell>
  );
}
