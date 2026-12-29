import type { Metadata } from "next";
import VaultPageClient from "../../src/components/VaultPageClient.js";
import { getCachedDashboardData } from "../../src/dashboard/getCachedDashboardData.js";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cofre PSN & Horas de Vida — Jotinha Tracker",
  description:
    "Recorde pessoal, cofre de troféus PSN e contador de horas de vida do Jotinha.",
};

export default async function VaultPage() {
  const data = await getCachedDashboardData();
  return (
    <VaultPageClient
      personalRecord={data.personalRecord}
      vault={data.vault}
      lifeCounter={data.lifeCounter}
    />
  );
}
