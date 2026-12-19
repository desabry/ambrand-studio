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
