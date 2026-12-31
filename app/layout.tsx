import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import { Cookie } from "next/font/google";
import type { ReactNode } from "react";
import DashboardShell from "../src/components/DashboardShell.js";
import {
  isChristmasMessageActive,
  isChristmasSeason,
} from "../src/dashboard/christmasSeason.js";
import { getCachedDashboardData } from "../src/dashboard/getCachedDashboardData.js";
import {
  isNewYearMessageActive,
  isNewYearSeason,
} from "../src/dashboard/newYearSeason.js";
import "./globals.css";

const cookieFont = Cookie({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-cookie",
});

export const dynamic = "force-dynamic";

function getMetadataBase(): URL {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000");

  return new URL(siteUrl);
}

export async function generateMetadata(): Promise<Metadata> {
  let roundedHours = 0;
  try {
    const data = await getCachedDashboardData();
    roundedHours = data.hero.roundedHours;
  } catch {
    roundedHours = 0;
  }

  const title = "Jotinha Tracker — Estatísticas PSN";
  const shareTitle = `Jotinha Tracker — Ontem Jotinha jogou ${roundedHours}h`;
  const description = `Ontem Jotinha jogou ${roundedHours}h. Dashboard diário de gameplay, troféus e platinas da PSN.`;

  return {
    metadataBase: getMetadataBase(),
    title,
    description,
    openGraph: {
      title: shareTitle,
      description,
      url: "/",
      type: "website",
      locale: "pt_BR",
      siteName: "Jotinha Tracker",
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
    },
    alternates: {
      types: {
        "application/rss+xml": [
          { url: "/rss.xml", title: "Jotinha Tracker — Feed RSS" },
        ],
      },
    },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const data = await getCachedDashboardData();
  const now = new Date();
  const navBadges = {
    today: `${data.hero.roundedHours}h`,
    vault: data.lifeCounter.totalHoursFormatted,
    platinums: String(data.vault.trophies.platinum),
    cemetery: String(data.cemetery.totalDropped),
  };

  return (
    <html lang="pt-BR" className={cookieFont.variable}>
      <body>
        <DashboardShell
          onlineId={data.onlineId}
          accountId={data.accountId}
          trophyLevel={data.vault.trophyLevel}
          rssPreviewItems={data.rssPreviewItems}
          navBadges={navBadges}
          defaultChristmasActive={isChristmasSeason(now)}
          defaultChristmasMessageActive={isChristmasMessageActive(now)}
          defaultNewYearActive={isNewYearSeason(now)}
          defaultNewYearMessageActive={isNewYearMessageActive(now)}
        >
          {children}
        </DashboardShell>
        <Analytics />
      </body>
    </html>
  );
}
