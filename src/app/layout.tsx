import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Fraunces, Nunito_Sans } from "next/font/google";
import AppShell from "./AppShell";
import { textScaleScript } from "@/lib/textScale";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  weight: ["400", "600", "700", "900"],
  style: ["normal", "italic"],
});

const nunitoSans = Nunito_Sans({
  subsets: ["latin"],
  variable: "--font-nunito",
  weight: ["400", "600", "700", "800"],
  style: ["normal", "italic"],
});

// Dark mode: the person's own choice (moon button) wins; with no choice yet, follow the phone's dark-mode setting.
const themeScript = `try{var t=localStorage.getItem('pfm_theme');if(t==='dark'||(t!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}`;

// Hide the boot splash instantly if it already showed earlier this session.
// This runs before first paint, so repeat visits never flash the splash.
const splashScript = `try{if(sessionStorage.getItem('pfm_splash_shown')==='1'){document.documentElement.classList.add('pfm-splash-done');}}catch(e){}`;

export const metadata: Metadata = {
  title: "Prayer Fire — Pray 3x, A Cure for Prayerlessness",
  description:
    "Pray 3 Times a Day — A Cure for Prayerlessness. Build a powerful daily prayer habit with guided sessions, a fasting tracker, multi-language scripture, and a global prayer community.",
  icons: {
    icon: "/logo-sm.png",
    apple: "/app-icon-512.png",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Pray 3x",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#053d2e" },
    { media: "(prefers-color-scheme: dark)", color: "#052e22" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fraunces.variable} ${nunitoSans.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: splashScript }} />
        <script dangerouslySetInnerHTML={{ __html: textScaleScript }} />
      </head>
      <body className="bg-page text-ink antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
