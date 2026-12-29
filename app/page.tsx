import TodayPageClient from "../src/components/TodayPageClient.js";
import type { MoodKey } from "../src/dashboard/buildDashboardData.js";
import { getCachedDashboardData } from "../src/dashboard/getCachedDashboardData.js";

export const dynamic = "force-dynamic";

const VALID_MOODS = new Set<MoodKey>(["chill", "grind", "marathon", "plat"]);
const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    preview?: string | string[];
    date?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const rawPreview = Array.isArray(sp?.preview) ? sp.preview[0] : sp?.preview;
  const previewMood =
    rawPreview && VALID_MOODS.has(rawPreview as MoodKey)
      ? (rawPreview as MoodKey)
      : undefined;

  const rawDate = Array.isArray(sp?.date) ? sp.date[0] : sp?.date;
  const initialDate =
    rawDate && DATE_PARAM_REGEX.test(rawDate) ? rawDate : undefined;

  const data = await getCachedDashboardData(previewMood);
  return <TodayPageClient data={data} initialDate={initialDate} />;
}
