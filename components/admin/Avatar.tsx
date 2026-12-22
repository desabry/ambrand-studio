"use client";

import { useState } from "react";

/** Round profile picture. Falls back to initials when there is no image or it fails to load. */
export function Avatar({ url, initials, name, size = 36, onRail = false }: { url?: string | null; initials: string; name?: string; size?: number; onRail?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImg = !!url && failed !== url;
  return (
    <span
      className={"relative grid shrink-0 place-items-center overflow-hidden rounded-full font-bold " + (onRail ? "bg-rail-active text-rail-active-ink" : "bg-ink text-bg")}
      style={{ width: size, height: size, fontSize: Math.round(size / 3) }}
      title={name}
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url!} alt={name ? `${name}'s photo` : "Profile photo"} className="h-full w-full object-cover" onError={() => setFailed(url!)} />
      ) : (
        initials || "A"
      )}
    </span>
  );
}
