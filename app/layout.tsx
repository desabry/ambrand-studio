import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/components/admin/auth";
import { I18nProvider } from "@/components/admin/i18n";
import { ToastProvider } from "@/components/admin/ui";

// Brand fonts, from the same files the public site uses.
const stara = localFont({
  variable: "--font-stara", display: "swap", adjustFontFallback: false,
  src: [
    { path: "../fonts/stara/Stara-Medium.otf", weight: "500" },
    { path: "../fonts/stara/Stara-SemiBold.otf", weight: "600" },
    { path: "../fonts/stara/Stara-Bold.otf", weight: "700" },
    { path: "../fonts/stara/Stara-Black.otf", weight: "900" },
  ],
});
const tajawal = localFont({
  variable: "--font-tajawal", display: "swap", adjustFontFallback: false,
  src: [
    { path: "../fonts/tajawal/Tajawal-Medium.ttf", weight: "500" },
    { path: "../fonts/tajawal/Tajawal-Bold.ttf", weight: "700" },
    { path: "../fonts/tajawal/Tajawal-Black.ttf", weight: "900" },
  ],
});

export const metadata: Metadata = {
  title: "Ambrand Studio · Admin",
  robots: { index: false, follow: false },
  icons: { icon: "/images/brand/favicon-64.png" },
};

// Applies the saved (or system) theme and language before first paint, so there is no flash.
const themeScript = `try{var t=localStorage.getItem('ambrand-admin-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');var l=localStorage.getItem('ambrand-admin-lang');if(l==='ar'||(!l&&/^ar/i.test(navigator.language))){document.documentElement.lang='ar';document.documentElement.dir='rtl'}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr" className={`${stara.variable} ${tajawal.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans font-medium">
        <I18nProvider><AuthProvider><ToastProvider>{children}</ToastProvider></AuthProvider></I18nProvider>
      </body>
    </html>
  );
}
