// Shared types and helpers for the Projects module.

export const CATEGORIES = [
  { key: "branding", label: "Brand Development" },
  { key: "logo", label: "Logo Design" },
  { key: "packaging", label: "Packaging" },
  { key: "motion", label: "Motion Graphics" },
  { key: "website", label: "Website Design" },
  { key: "3d", label: "3D Design" },
] as const;

export const STATUSES = ["idea", "draft", "in progress", "completed", "published", "archived"] as const;
export type Status = (typeof STATUSES)[number];

export type Block =
  | { type: "image"; url: string }
  | { type: "grid"; cols: 2 | 3; urls: string[] }
  | { type: "text"; heading: string; heading_ar: string; body: string; body_ar: string }
  | { type: "video"; url: string }
  | { type: "button"; label: string; label_ar: string; url: string };

export const PAGE_BGS = [
  { hex: "", label: "Default" },
  { hex: "#010101", label: "Black" },
  { hex: "#F1F1F2", label: "Light grey" },
  { hex: "#DA1F26", label: "Brand red" },
  { hex: "#545759", label: "Dark grey" },
] as const;

/** YouTube / Vimeo links only. Returns the embed URL, or null. */
export function videoEmbed(url: string): string | null {
  const u = url.trim();
  let m = u.match(/^https:\/\/(?:www\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})/);
  if (!m) m = u.match(/^https:\/\/youtu\.be\/([\w-]{11})/);
  if (m) return `https://www.youtube.com/embed/${m[1]}`;
  m = u.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d+)/);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}

export function galleryFromBlocks(blocks: Block[]): string[] {
  const out: string[] = [];
  blocks.forEach((b) => {
    if (b.type === "image") out.push(b.url);
    else if (b.type === "grid") out.push(...b.urls);
  });
  return Array.from(new Set(out));
}

export type Project = {
  id: string;
  title: string;
  title_ar: string | null;
  client: string | null;
  client_ar: string | null;
  category: string | null;
  year: string | null;
  status: Status;
  services: string | null;
  services_ar: string | null;
  challenge: string | null;
  challenge_ar: string | null;
  solution: string | null;
  solution_ar: string | null;
  description: string | null;
  cover_url: string | null;
  gallery: string[];
  blocks: Block[] | null;
  page_bg: string | null;
  project_url: string | null;
  featured: boolean;
  sort_order: number;
  created_at: string | null;
  updated_at: string | null;
  created_by: string | null;
};

export const EMPTY_PROJECT: Omit<Project, "id" | "created_at" | "updated_at" | "created_by"> = {
  title: "",
  title_ar: "",
  client: "",
  client_ar: "",
  category: "branding",
  year: String(new Date().getFullYear()),
  status: "draft",
  services: "",
  services_ar: "",
  challenge: "",
  challenge_ar: "",
  solution: "",
  solution_ar: "",
  description: "",
  cover_url: "",
  gallery: [],
  blocks: [] as Block[],
  page_bg: "",
  project_url: "",
  featured: false,
  sort_order: 0,
};

export function categoryKey(cat: string | null | undefined) {
  const c = String(cat || "").toLowerCase();
  if (c.includes("logo")) return "logo";
  if (c.includes("pack")) return "packaging";
  if (c.includes("motion") || c.includes("video")) return "motion";
  if (c.includes("web") || c.includes("ui")) return "website";
  if (c.includes("3d")) return "3d";
  return "branding";
}

export function categoryLabel(cat: string | null | undefined) {
  const k = categoryKey(cat);
  return CATEGORIES.find((c) => c.key === k)?.label ?? "Brand Development";
}

export const STATUS_LABEL: Record<Status, string> = {
  idea: "Idea",
  draft: "Draft",
  "in progress": "In progress",
  completed: "Completed",
  published: "Published",
  archived: "Archived",
};
