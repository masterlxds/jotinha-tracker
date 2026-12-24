import DashboardClient from "../src/components/DashboardClient.js";
import {
  loadDashboardData,
  type MoodKey,
} from "../src/dashboard/buildDashboardData.js";
import ChristmasModal from "../src/components/ChristmasModal.js";
import {
  isChristmasMessageActive,
  isChristmasSeason,
} from "../src/dashboard/christmasSeason.js";

export const dynamic = "force-dynamic";

const VALID_MOODS = new Set<MoodKey>(["chill", "grind", "marathon", "plat"]);

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    preview?: string | string[];
    christmas?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const rawPreview = Array.isArray(sp?.preview) ? sp.preview[0] : sp?.preview;
  const previewMood =
    rawPreview && VALID_MOODS.has(rawPreview as MoodKey)
      ? (rawPreview as MoodKey)
      : undefined;
  const rawChristmas = Array.isArray(sp?.christmas)
    ? sp.christmas[0]
    : sp?.christmas;
  const christmasActive =
    rawChristmas === "1"
      ? true
      : rawChristmas === "0"
        ? false
        : isChristmasSeason();
  const data = await loadDashboardData({ previewMood });
  return (
    <>
      <DashboardClient data={data} christmasActive={christmasActive} />
      {christmasActive && isChristmasMessageActive() ? <ChristmasModal /> : null}
    </>
  );
}
