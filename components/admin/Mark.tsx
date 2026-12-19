// Brand mark and wordmark, served from the public site's /images folder
// (the dashboard lives at /admin on the same host).
export function Mark({ size = 32 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/images/brand/mark-512.png" alt="" width={size} height={size} className="shrink-0 rounded-[9px]" />
  );
}

export function Wordmark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/images/brand/cases/ambrand-horizontal-red.svg" alt="Ambrand Studio" width={124} height={27} className="h-[27px] w-auto dark:brightness-0 dark:invert" />
  );
}
