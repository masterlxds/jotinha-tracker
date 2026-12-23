import type { Metadata } from "next";
import type { ReactNode } from "react";
import { loadDashboardData } from "../src/dashboard/buildDashboardData.js";
import "./globals.css";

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
    const data = await loadDashboardData();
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
