import { cache } from "react";
import { loadDashboardData, type MoodKey } from "./buildDashboardData.js";

export const getCachedDashboardData = cache(async (previewMood?: MoodKey) => {
  return loadDashboardData({ previewMood });
});
