import type { Metadata } from "next";
import PlatinumsPageClient from "../../src/components/PlatinumsPageClient.js";
import { getCachedDashboardData } from "../../src/dashboard/getCachedDashboardData.js";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platinas & Mural do Auto-Pop — Jotinha Tracker",
  description:
    "Top 5 platinas mais rápidas sem auto-pop e mural interativo do auto-pop.",
};

export default async function PlatinumsPage() {
  const data = await getCachedDashboardData();
  return (
    <PlatinumsPageClient
      fastestPlatinums={data.fastestPlatinums}
      autopopPlatinums={data.autopopPlatinums}
    />
  );
}
