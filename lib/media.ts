import { tr } from "@/lib/adminAr";
import { createClient } from "@/lib/supabase/client";

// All site media lives in the public "uploads" bucket under media/.
// The bucket only accepts these types and up to 50 MB; uploading and listing
// are limited to owner/designer accounts by storage policies.
export const BUCKET = "uploads";
export const FOLDER = "media";
export const MAX_BYTES = 50 * 1024 * 1024;
export const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "video/mp4", "video/webm"];

export type MediaItem = {
  path: string;
  name: string;
  url: string;
  size: number;
  type: string;
  created_at: string;
};

export function isVideo(urlOrType: string) {
  return /video\/|\.(mp4|webm)(\?|$)/i.test(urlOrType);
}

export function prettyBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function validateFile(f: File): string | null {
  if (!ACCEPT.includes(f.type)) return tr("{x}: use JPG, PNG, WebP, AVIF, GIF, MP4 or WebM.", { x: f.name });
  if (f.size > MAX_BYTES) return tr("{x} is {size}. The limit is 50 MB.", { x: f.name, size: prettyBytes(f.size) });
  return null;
}

function safeName(name: string) {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "file";
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  return ext ? `${base}.${ext}` : base;
}

export async function uploadFile(f: File): Promise<MediaItem> {
  const problem = validateFile(f);
  if (problem) throw new Error(problem);
  const supabase = createClient();
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  const path = `${FOLDER}/${stamp}-${rand}-${safeName(f.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, f, {
    contentType: f.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, name: path.split("/").pop()!, url: data.publicUrl, size: f.size, type: f.type, created_at: new Date().toISOString() };
}

export async function listMedia(): Promise<MediaItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BUCKET).list(FOLDER, {
    limit: 1000,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw new Error(error.message);
  return (data || [])
    .filter((o) => o.id && o.name !== ".emptyFolderPlaceholder")
    .map((o) => {
      const path = `${FOLDER}/${o.name}`;
      const meta = (o.metadata || {}) as { size?: number; mimetype?: string };
      return {
        path,
        name: o.name,
        url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
        size: meta.size ?? 0,
        type: meta.mimetype ?? "",
        created_at: o.created_at ?? "",
      };
    });
}

export async function deleteMedia(path: string) {
  const supabase = createClient();
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

/** Readable file name without the time/random prefix added on upload. */
export function displayName(name: string) {
  return name.replace(/^[a-z0-9]+-[a-z0-9]{5}-/, "");
}

/** Square, centred crop of an image to `size` px, returned as a WebP/JPEG blob. */
async function cropSquare(file: File, size = 320): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error(tr("That file couldn't be read as an image.")));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(tr("Your browser can't process images."));
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.88));
    if (!blob) throw new Error(tr("Couldn't prepare the photo."));
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const AVATAR_MAX = 10 * 1024 * 1024;

/** Uploads a profile picture (cropped square) and returns its public URL. */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  if (!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)) throw new Error(tr("Choose a JPG, PNG, WebP, AVIF or GIF image."));
  if (file.size > AVATAR_MAX) throw new Error(tr("The photo is larger than 10 MB. Choose a smaller one."));
  const blob = await cropSquare(file);
  const supabase = createClient();
  const path = `avatars/${userId}-${Date.now().toString(36)}.webp`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message.includes("row-level security") ? tr("Your account can't upload photos yet. Ask the owner to give you the Designer role.") : error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Best-effort removal of an old avatar file from the bucket. */
export async function removeAvatarFile(url: string | null | undefined) {
  const m = url?.match(/\/uploads\/(avatars\/[^?]+)/);
  if (m) await createClient().storage.from(BUCKET).remove([m[1]]).catch(() => {});
}
