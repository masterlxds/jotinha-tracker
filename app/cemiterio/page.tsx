import type { Metadata } from "next";
import CemeteryPageClient from "../../src/components/CemeteryPageClient.js";
import { getCachedDashboardData } from "../../src/dashboard/getCachedDashboardData.js";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cemitério dos Dropados — Jotinha Tracker",
  description:
    "Jogos abaixo de 100% e sem atividade há mais de 30 dias no perfil PSN do Jotinha.",
};

export default async function CemeteryPage() {
  const data = await getCachedDashboardData();
  return <CemeteryPageClient cemetery={data.cemetery} />;
}
