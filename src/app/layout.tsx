import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { cookies } from "next/headers";
import { DemoBanner } from "@/components/demo-banner";
import { isDemoMode } from "@/lib/demo";
import "./globals.css";

const sans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
});

const serif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
});

const demo = process.env.MONEY_TRACKER_DEMO === "1";

export const metadata: Metadata = {
  title: demo ? "Spending Tracker — Demo (sample data)" : "Spending Tracker",
  description: demo
    ? "Sandbox demo with sample data — not a real ledger"
    : "Personal spending entry and analysis",
  // iOS ignores the manifest's `display` without this; enables standalone mode
  // when added to the home screen.
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: demo ? "Spending Tracker Demo" : "Spending Tracker",
  },
  ...(demo ? { robots: { index: false, follow: false } } : {}),
};

export async function generateViewport(): Promise<Viewport> {
  // Theme is server-driven via the `theme` cookie (see RootLayout), so the
  // browser-chrome color is computed per request rather than via media queries.
  const theme = (await cookies()).get("theme")?.value;
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover", // enables env(safe-area-inset-*) on iOS
    themeColor: theme === "light" ? "#fafafa" : "#171b26", // --background values
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Dark is the default; only an explicit "light" cookie opts out.
  const theme = (await cookies()).get("theme")?.value;
  const isDark = theme !== "light";

  if (isDemoMode()) {
    const { noteDemoRequest } = await import("@/lib/demo-runtime");
    noteDemoRequest();
  }

  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} h-full${
        isDark ? " dark" : ""
      }`}
    >
      <body className="min-h-full bg-zinc-50 font-sans text-zinc-900 antialiased">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
