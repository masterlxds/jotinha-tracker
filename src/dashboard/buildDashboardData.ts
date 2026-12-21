import path from "node:path";
import { buildActivityReport } from "../report/diff.js";
import { FileSnapshotStore, loadPlatinumCache } from "../storage/fileStore.js";
import type {
  DailyActivity,
  GameSnapshot,
  PlatinumCacheFile,
  PlatinumTimingRecord,
  PlayerDailySnapshot,
  TrophyTitleSnapshot,
} from "../storage/types.js";
import {
  formatDurationPt,
  formatPlatinumSpeedPt,
  formatPlaytimePt,
  type DashboardAutopopPlatinum,
  type DashboardCemetery,
  type DashboardData,
  type DashboardDroppedGame,
  type DashboardDay,
  type DashboardFastestPlatinum,
  type DashboardGameEntry,
  type DashboardHero,
  type DashboardLifeCounter,
  type DashboardPersonalRecord,
  type DashboardPlatinumGain,
  type DashboardVault,
  type DashboardVaultGame,
  type DashboardWeek,
  type MoodKey,
  type MoodLabel,
  type RssPreviewItem,
} from "./dashboardShared.js";

export {
  computeChairThermometer,
  computeTouchGrass,
  formatDurationPt,
  formatPlatinumSpeedPt,
  formatPlaytimePt,
  type ChairThermometerState,
  type DashboardAutopopPlatinum,
  type DashboardCemetery,
  type DashboardData,
  type DashboardDroppedGame,
  type DashboardDay,
  type DashboardFastestPlatinum,
  type DashboardGameEntry,
  type DashboardHero,
  type DashboardLifeCounter,
  type DashboardPersonalRecord,
  type DashboardPlatinumGain,
  type DashboardVault,
  type DashboardVaultGame,
  type DashboardWeek,
  type MoodKey,
  type MoodLabel,
  type RssPreviewItem,
  type TouchGrassState,
} from "./dashboardShared.js";

const DOW_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
const MONTH_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

function roundUpHours(totalDeltaSeconds: number): number {
  return totalDeltaSeconds <= 0 ? 0 : Math.ceil(totalDeltaSeconds / 3600);
}

function classifyMood(
  totalDeltaSeconds: number,
  platinumDelta: number
): { mood: MoodKey; moodLabel: MoodLabel } {
  if (platinumDelta > 0) {
    return { mood: "plat", moodLabel: "Parabéns pela platina" };
  }
  const hours = totalDeltaSeconds / 3600;
  if (hours <= 3) {
    return { mood: "chill", moodLabel: "Jogatina Tranquila" };
  }
  if (hours <= 5) {
    return { mood: "grind", moodLabel: "Grind" };
  }
  return { mood: "marathon", moodLabel: "Maratona" };
}

function normalizeTitleName(name: string): string {
  return name.toLowerCase().replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
}

function normalizeBaseTitleName(name: string): string {
  return normalizeTitleName(name)
    .replace(/\s*\(playstation\s*\d+\)$/i, "")
    .replace(/[:\-–—]/g, " ")
    .replace(/\s+(remastered|director['’]s cut)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchGameSnapshotForPlatinum(
  rec: PlatinumTimingRecord,
  games: GameSnapshot[]
): GameSnapshot | undefined {
  const targetExact = normalizeTitleName(rec.name);
  const targetBase = normalizeBaseTitleName(rec.name);

  let candidates = games.filter(
    (g) => normalizeTitleName(g.name) === targetExact
  );
  if (candidates.length === 0 && targetBase) {
    candidates = games.filter(
      (g) => normalizeBaseTitleName(g.name) === targetBase
    );
  }
  if (candidates.length === 0) {
    return undefined;
  }

  const platUpper = rec.platform.toUpperCase();
  const preferredPlatform = platUpper.includes("PS5")
    ? "PS5"
    : platUpper.includes("PS4")
      ? "PS4"
      : platUpper.includes("PS3")
        ? "PS3"
        : null;

  if (preferredPlatform) {
    const platformMatches = candidates.filter(
      (g) => formatPlatformLabel(g.category, g.titleId) === preferredPlatform
    );
    if (platformMatches.length > 0) {
      candidates = platformMatches;
    }
  }

  if (typeof rec.matchedPlayDurationSeconds === "number") {
    const exactDurationMatch = candidates.find(
      (g) => g.playDurationSeconds === rec.matchedPlayDurationSeconds
    );
    if (exactDurationMatch) {
      return exactDurationMatch;
    }
  }

  return [...candidates].sort((a, b) => {
    const imgDiff = Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl));
    if (imgDiff !== 0) return imgDiff;
    return b.playDurationSeconds - a.playDurationSeconds;
  })[0];
}

function formatPlatformLabel(category: string, titleId?: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("ps5")) return "PS5";
  if (lower.includes("ps4")) return "PS4";
  if (lower.includes("ps3")) return "PS3";
  if (lower.includes("vita")) return "PS Vita";
  if (titleId) {
    const upperId = titleId.toUpperCase();
    if (upperId.startsWith("PPSA")) return "PS5";
    if (upperId.startsWith("CUSA")) return "PS4";
  }
  return "PSN";
}

function parseIsoDateUtc(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1, 12, 0, 0));
}

function formatIsoDateUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysUtc(dateStr: string, offsetDays: number): string {
  const d = parseIsoDateUtc(dateStr);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return formatIsoDateUtc(d);
}

function getMondayOfWeek(dateStr: string): string {
  const d = parseIsoDateUtc(dateStr);
  const dow = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const offsetFromMonday = (dow + 6) % 7;
  return addDaysUtc(dateStr, -offsetFromMonday);
}

function formatDateMeta(dateStr: string): {
  dayOfWeekShort: string;
  dayMonth: string;
  fullLabel: string;
  formattedDate: string;
} {
  const d = parseIsoDateUtc(dateStr);
  const dow = DOW_SHORT[d.getUTCDay()];
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const mon = MONTH_SHORT[d.getUTCMonth()];
  const yyyy = d.getUTCFullYear();
  return {
    dayOfWeekShort: dow,
    dayMonth: `${dd}/${mm}`,
    fullLabel: `${dow}, ${dd} ${mon} ${yyyy}`,
    formattedDate: `${dd}/${mm}/${yyyy}`,
  };
}

function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  const start = parseIsoDateUtc(weekStart);
  const end = parseIsoDateUtc(weekEnd);
  const startDay = String(start.getUTCDate()).padStart(2, "0");
  const startMonth = MONTH_SHORT[start.getUTCMonth()];
  const endDay = String(end.getUTCDate()).padStart(2, "0");
  const endMonth = MONTH_SHORT[end.getUTCMonth()];
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  if (startYear === endYear) {
    return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
  }
  return `${startDay} ${startMonth} ${startYear} – ${endDay} ${endMonth} ${endYear}`;
}

function formatPubDatePt(dateStr: string, capturedAt?: string): string {
  if (capturedAt) {
    const parsed = new Date(capturedAt);
    if (!Number.isNaN(parsed.getTime())) {
      const brtMs = parsed.getTime() - 3 * 3600 * 1000;
      const brt = new Date(brtMs);
      const meta = formatDateMeta(formatIsoDateUtc(brt));
      const hh = String(brt.getUTCHours()).padStart(2, "0");
      const mm = String(brt.getUTCMinutes()).padStart(2, "0");
      return `${meta.fullLabel} · ${hh}:${mm} BRT`;
    }
  }
  return formatDateMeta(dateStr).fullLabel;
}

function makeUntrackedDay(dateStr: string): DashboardDay {
  const meta = formatDateMeta(dateStr);
  return {
    date: dateStr,
    dayOfWeekShort: meta.dayOfWeekShort,
    dayMonth: meta.dayMonth,
    fullLabel: meta.fullLabel,
    isTracked: false,
    totalDeltaSeconds: 0,
    roundedHours: 0,
    totalDeltaSessions: 0,
    mood: "chill",
    moodLabel: "Jogatina Tranquila",
    bannerUrl: "/api/banner/chill",
    hasPlatinum: false,
    platinumGames: [],
    games: [],
    deltaTrophies: { bronze: 0, silver: 0, gold: 0, platinum: 0 },
  };
}

function buildGameImageLookup(games: GameSnapshot[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const game of games) {
    if (game.imageUrl) {
      const key = normalizeTitleName(game.name);
      if (key && !map.has(key)) {
        map.set(key, game.imageUrl);
      }
    }
  }
  return map;
}

function pickSubtitle(
  totalDeltaSeconds: number,
  primaryGameName?: string,
  extraGamesCount = 0
): string {
  const duration = formatDurationPt(totalDeltaSeconds);
  if (!primaryGameName || totalDeltaSeconds <= 0) {
    return "Sem sessões registradas neste dia";
  }
  const suffix = extraGamesCount > 0 ? ` +${extraGamesCount}` : "";
  return `${duration} jogados · ${primaryGameName}${suffix}`;
}

function deterministicMessageIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 15;
}

function buildDashboardDay(
  activity: DailyActivity,
  snapshot: PlayerDailySnapshot | undefined,
  gameImageMap: Map<string, string>
): DashboardDay {
  // Snapshots são coletados de madrugada, então a atividade sempre refere-se ao dia anterior
  const activityDate = addDaysUtc(activity.date, -1);
  const meta = formatDateMeta(activityDate);
  const roundedHours = roundUpHours(activity.totalDeltaSeconds);
  const { mood, moodLabel } = classifyMood(
    activity.totalDeltaSeconds,
    activity.deltaTrophies.platinum
  );

  const games: DashboardGameEntry[] = activity.games.map((g) => ({
    titleId: g.titleId,
    name: g.name,
    category: g.category,
    platformLabel: formatPlatformLabel(g.category, g.titleId),
    imageUrl: g.imageUrl || gameImageMap.get(normalizeTitleName(g.name)),
    deltaSeconds: g.deltaSeconds,
    deltaSessions: g.deltaSessions,
  }));

  const snapTotalPlatinums =
    snapshot?.trophies?.summary.earnedTrophies.platinum;

  const rawPlats = activity.trophyGains.filter(
    (t) => t.deltaTrophies.platinum > 0
  );

  const platinumGames: DashboardPlatinumGain[] = rawPlats.map((t, idx) => {
    const resolvedImage =
      t.iconUrl || gameImageMap.get(normalizeTitleName(t.name));
    const platinumNumber =
      typeof snapTotalPlatinums === "number" && snapTotalPlatinums > 0
        ? Math.max(1, snapTotalPlatinums - (rawPlats.length - 1 - idx))
        : undefined;
    return {
      npCommunicationId: t.npCommunicationId,
      name: t.name,
      platform: t.platform,
      imageUrl: resolvedImage,
      platinumNumber,
    };
  });

  return {
    date: activityDate,
    dayOfWeekShort: meta.dayOfWeekShort,
    dayMonth: meta.dayMonth,
    fullLabel: meta.fullLabel,
    capturedAt: snapshot?.capturedAt,
    isTracked: true,
    totalDeltaSeconds: activity.totalDeltaSeconds,
    roundedHours,
    totalDeltaSessions: activity.totalDeltaSessions,
    mood,
    moodLabel,
    bannerUrl: `/api/banner/${mood}`,
    hasPlatinum: activity.deltaTrophies.platinum > 0,
    platinumGames,
    games,
    deltaTrophies: { ...activity.deltaTrophies },
  };
}

function buildHeroFromDay(
  day: DashboardDay,
  fallbackPlatinumTotal: number
): DashboardHero {
  const primary = day.games[0];
  const firstPlat = day.platinumGames[0];

  const hero: DashboardHero = {
    date: day.date,
    mood: day.mood,
    moodLabel: day.moodLabel,
    bannerSlot: day.mood,
    bannerUrl: `/api/banner/${day.mood}`,
    headline: `Ontem Jotinha jogou ${day.roundedHours} h`,
    totalDeltaSeconds: day.totalDeltaSeconds,
    roundedHours: day.roundedHours,
    durationFormatted: formatDurationPt(day.totalDeltaSeconds),
    subtitle: pickSubtitle(
      day.totalDeltaSeconds,
      primary?.name ?? firstPlat?.name,
      Math.max(0, day.games.length - 1)
    ),
    primaryGame: primary
      ? {
          name: primary.name,
          platformLabel: primary.platformLabel,
          imageUrl: primary.imageUrl,
        }
      : undefined,
  };

  if (day.hasPlatinum) {
    const platName = firstPlat?.name ?? primary?.name ?? "PlayStation";
    const platPlatform =
      firstPlat?.platform ?? primary?.platformLabel ?? "PS5";
    const platImage = firstPlat?.imageUrl ?? primary?.imageUrl;
    const platNum =
      firstPlat?.platinumNumber ?? Math.max(1, fallbackPlatinumTotal);

    hero.platinumGain = {
      name: platName,
      platformLabel: platPlatform,
      imageUrl: platImage,
      platinumNumber: platNum,
      initialMessageIndex: deterministicMessageIndex(`${day.date}:${platName}`),
    };
  }

  return hero;
}

function buildVault(latestSnapshot: PlayerDailySnapshot): DashboardVault {
  const earned = latestSnapshot.trophies?.summary.earnedTrophies ?? {
    bronze: 0,
    silver: 0,
    gold: 0,
    platinum: 0,
  };
  const totalTrophies =
    latestSnapshot.trophies?.summary.totalEarned ??
    earned.bronze + earned.silver + earned.gold + earned.platinum;

  const sortedByTime = [...latestSnapshot.games].sort(
    (a, b) => b.playDurationSeconds - a.playDurationSeconds
  );

  const mostPlayedGames: DashboardVaultGame[] = sortedByTime
    .slice(0, 2)
    .map((g) => ({
      titleId: g.titleId,
      name: g.name,
      platformLabel: formatPlatformLabel(g.category, g.titleId),
      imageUrl: g.imageUrl,
      totalSeconds: g.playDurationSeconds,
      hoursFormatted: `${(g.playDurationSeconds / 3600)
        .toFixed(1)
        .replace(".", ",")}h`,
    }));

  return {
    onlineId: latestSnapshot.onlineId,
    accountId: latestSnapshot.accountId,
    totalLibraryGames: latestSnapshot.totalGames || latestSnapshot.games.length,
    trophyLevel: latestSnapshot.trophies?.summary.trophyLevel ?? 0,
    trophies: {
      platinum: earned.platinum,
      gold: earned.gold,
      silver: earned.silver,
      bronze: earned.bronze,
      total: totalTrophies,
    },
    mostPlayedGames,
  };
}

function buildWeeks(
  trackedDays: DashboardDay[],
  fallbackAnchorDate: string
): DashboardWeek[] {
  const trackedByDate = new Map<string, DashboardDay>();
  const weekStarts = new Set<string>();

  for (const day of trackedDays) {
    trackedByDate.set(day.date, day);
    weekStarts.add(getMondayOfWeek(day.date));
  }

  if (weekStarts.size === 0) {
    weekStarts.add(getMondayOfWeek(fallbackAnchorDate));
  }

  const sortedStarts = [...weekStarts].sort((a, b) => a.localeCompare(b));

  return sortedStarts.map((weekStart) => {
    const weekEnd = addDaysUtc(weekStart, 6);
    const days: DashboardDay[] = [];
    let totalWeekSeconds = 0;
    let activeDaysCount = 0;
    let maxScaleHours = 6;

    for (let offset = 0; offset < 7; offset += 1) {
      const dateStr = addDaysUtc(weekStart, offset);
      const existing = trackedByDate.get(dateStr);
      const day = existing ?? makeUntrackedDay(dateStr);
      days.push(day);
      totalWeekSeconds += day.totalDeltaSeconds;
      if (day.totalDeltaSeconds > 0) {
        activeDaysCount += 1;
      }
      if (day.roundedHours > maxScaleHours) {
        maxScaleHours = day.roundedHours;
      }
    }

    return {
      id: weekStart,
      weekStart,
      weekEnd,
      rangeLabel: formatWeekRangeLabel(weekStart, weekEnd),
      totalWeekSeconds,
      activeDaysCount,
      maxScaleHours,
      days,
    };
  });
}

function buildPersonalRecord(
  allTrackedDaysDesc: DashboardDay[]
): DashboardPersonalRecord | null {
  let best: DashboardDay | null = null;
  for (const day of allTrackedDaysDesc) {
    if (day.totalDeltaSeconds <= 0) continue;
    if (!best || day.totalDeltaSeconds > best.totalDeltaSeconds) {
      best = day;
    }
  }
  if (!best) {
    return null;
  }

  const primary = best.games[0];
  const meta = formatDateMeta(best.date);

  return {
    date: best.date,
    formattedDate: meta.formattedDate,
    dayOfWeekShort: best.dayOfWeekShort,
    totalDeltaSeconds: best.totalDeltaSeconds,
    durationFormatted: formatDurationPt(best.totalDeltaSeconds),
    roundedHours: best.roundedHours,
    primaryGameName: primary?.name ?? "PlayStation",
    primaryGamePlatform: primary?.platformLabel ?? "PSN",
    primaryGameImageUrl: primary?.imageUrl,
    extraGamesCount: Math.max(0, best.games.length - 1),
  };
}

function buildRssPreviewItems(
  allTrackedDaysDesc: DashboardDay[]
): RssPreviewItem[] {
  return allTrackedDaysDesc.slice(0, 5).map((day) => {
    const firstPlat = day.platinumGames[0];
    const title =
      day.hasPlatinum && firstPlat
        ? `🏆 PLATINA${
            firstPlat.platinumNumber ? ` #${firstPlat.platinumNumber}` : ""
          }! Ontem Jotinha jogou ${day.roundedHours} h e platinou ${
            firstPlat.name
          }!`
        : `Ontem Jotinha jogou ${day.roundedHours} h`;

    const gameNames = day.games.slice(0, 2).map((g) => g.name);
    const extraCount = Math.max(0, day.games.length - 2);
    const gamesText =
      gameNames.length > 0
        ? `${gameNames.join(", ")}${extraCount > 0 ? ` +${extraCount}` : ""}`
        : "Sem sessões registradas";

    const summary =
      day.totalDeltaSeconds > 0
        ? `${gamesText} · ${formatDurationPt(day.totalDeltaSeconds)} jogados · ${
            day.moodLabel
          }`
        : `${gamesText} · ${day.moodLabel}`;

    return {
      date: day.date,
      pubDateFormatted: formatPubDatePt(day.date, day.capturedAt),
      title,
      summary,
      hasPlatinum: day.hasPlatinum,
    };
  });
}

function pickPreviewPrimaryGame(latestSnapshot: PlayerDailySnapshot): {
  name: string;
  platformLabel: string;
  imageUrl?: string;
} {
  const byRecent = [...latestSnapshot.games].sort((a, b) => {
    const aTime = a.lastPlayedDateTime ?? "";
    const bTime = b.lastPlayedDateTime ?? "";
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    return b.playDurationSeconds - a.playDurationSeconds;
  });

  const chosen = byRecent.find((g) => Boolean(g.imageUrl)) ?? byRecent[0];
  if (!chosen) {
    return { name: "PlayStation", platformLabel: "PS5" };
  }
  return {
    name: chosen.name,
    platformLabel: formatPlatformLabel(chosen.category, chosen.titleId),
    imageUrl: chosen.imageUrl,
  };
}

function pickPreviewPlatinumTitle(
  latestSnapshot: PlayerDailySnapshot,
  gameImageMap: Map<string, string>
): {
  name: string;
  platformLabel: string;
  imageUrl?: string;
} {
  const titles: TrophyTitleSnapshot[] = latestSnapshot.trophies?.titles ?? [];
  const platinated = titles
    .filter((t) => t.earnedTrophies.platinum > 0)
    .sort((a, b) => b.lastUpdatedDateTime.localeCompare(a.lastUpdatedDateTime));

  const chosen = platinated[0];
  if (chosen) {
    return {
      name: chosen.name,
      platformLabel: chosen.platform || "PS5",
      imageUrl:
        chosen.iconUrl || gameImageMap.get(normalizeTitleName(chosen.name)),
    };
  }
  return pickPreviewPrimaryGame(latestSnapshot);
}

function applyPreviewMood(
  hero: DashboardHero,
  previewMood: MoodKey,
  latestSnapshot: PlayerDailySnapshot,
  gameImageMap: Map<string, string>,
  vault: DashboardVault
): DashboardHero {
  const previewPrimary = hero.primaryGame ?? pickPreviewPrimaryGame(latestSnapshot);

  if (previewMood === "plat") {
    const platTitle = pickPreviewPlatinumTitle(latestSnapshot, gameImageMap);
    const totalDeltaSeconds = 20520; // 5h 42m -> 6 h
    const roundedHours = roundUpHours(totalDeltaSeconds);
    const platNum = Math.max(1, vault.trophies.platinum);
    return {
      date: hero.date,
      mood: "plat",
      moodLabel: "Parabéns pela platina",
      bannerSlot: "plat",
      bannerUrl: "/api/banner/plat",
      headline: `Ontem Jotinha jogou ${roundedHours} h`,
      totalDeltaSeconds,
      roundedHours,
      durationFormatted: formatDurationPt(totalDeltaSeconds),
      subtitle: `${formatDurationPt(totalDeltaSeconds)} jogados · ${platTitle.name}`,
      primaryGame: platTitle,
      platinumGain: {
        name: platTitle.name,
        platformLabel: platTitle.platformLabel,
        imageUrl: platTitle.imageUrl,
        platinumNumber: platNum,
        initialMessageIndex: deterministicMessageIndex(
          `${hero.date}:${platTitle.name}:preview`
        ),
      },
    };
  }

  const secondsByMood: Record<Exclude<MoodKey, "plat">, number> = {
    chill: 7800, // 2h 10m -> 3 h
    grind: 15600, // 4h 20m -> 5 h
    marathon: 22680, // 6h 18m -> 7 h
  };

  const totalDeltaSeconds = secondsByMood[previewMood];
  const roundedHours = roundUpHours(totalDeltaSeconds);
  const { mood, moodLabel } = classifyMood(totalDeltaSeconds, 0);

  return {
    date: hero.date,
    mood,
    moodLabel,
    bannerSlot: mood,
    bannerUrl: `/api/banner/${mood}`,
    headline: `Ontem Jotinha jogou ${roundedHours} h`,
    totalDeltaSeconds,
    roundedHours,
    durationFormatted: formatDurationPt(totalDeltaSeconds),
    subtitle: `${formatDurationPt(totalDeltaSeconds)} jogados · ${previewPrimary.name}`,
    primaryGame: previewPrimary,
    platinumGain: undefined,
  };
}

function formatIsoTimestampDatePt(isoStr: string | null): string | null {
  if (!isoStr) return null;
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return null;
  // Converte para BRT (UTC-3) para consistência com o dashboard
  const brt = new Date(parsed.getTime() - 3 * 3600 * 1000);
  const dd = String(brt.getUTCDate()).padStart(2, "0");
  const mm = String(brt.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = brt.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildFastestPlatinums(
  platinumCache: PlatinumCacheFile | null | undefined,
  gameImageMap: Map<string, string>,
  limit = 5
): DashboardFastestPlatinum[] {
  if (!platinumCache) return [];

  const eligible = Object.values(platinumCache.platinums)
    .filter(
      (rec) =>
        rec.isReliable &&
        !rec.isLikelyAutopop &&
        typeof rec.durationSeconds === "number" &&
        Number.isFinite(rec.durationSeconds)
    )
    .sort((a, b) => {
      const diff = (a.durationSeconds as number) - (b.durationSeconds as number);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

  return eligible.slice(0, limit).map((rec, idx) => {
    const durationSeconds = rec.durationSeconds as number;
    const resolvedImage =
      rec.iconUrl || gameImageMap.get(normalizeTitleName(rec.name));

    return {
      rank: idx + 1,
      npCommunicationId: rec.npCommunicationId,
      name: rec.name,
      platform: rec.platform,
      imageUrl: resolvedImage,
      durationSeconds,
      durationFormatted: formatPlatinumSpeedPt(durationSeconds),
      platinumEarnedAt: rec.platinumEarnedAt,
      platinumDateFormatted: formatIsoTimestampDatePt(rec.platinumEarnedAt),
      earnedTrophiesCount: rec.earnedGroupTrophies,
    };
  });
}

function buildAutopopPlatinums(
  platinumCache: PlatinumCacheFile | null | undefined,
  latestGames: GameSnapshot[],
  gameImageMap: Map<string, string>
): DashboardAutopopPlatinum[] {
  if (!platinumCache) return [];

  const autopops = Object.values(platinumCache.platinums)
    .filter((rec) => rec.isLikelyAutopop)
    .sort((a, b) => {
      const timeA = a.platinumEarnedAt ?? a.lastTrophyEarnedAt ?? "";
      const timeB = b.platinumEarnedAt ?? b.lastTrophyEarnedAt ?? "";
      if (timeA !== timeB) return timeB.localeCompare(timeA);
      return a.name.localeCompare(b.name);
    });

  return autopops.map((rec) => {
    const matchedGame = matchGameSnapshotForPlatinum(rec, latestGames);
    const resolvedImage =
      rec.iconUrl ||
      matchedGame?.imageUrl ||
      gameImageMap.get(normalizeTitleName(rec.name));

    const playDurationSeconds =
      typeof rec.matchedPlayDurationSeconds === "number" &&
      Number.isFinite(rec.matchedPlayDurationSeconds)
        ? rec.matchedPlayDurationSeconds
        : matchedGame &&
            typeof matchedGame.playDurationSeconds === "number" &&
            Number.isFinite(matchedGame.playDurationSeconds)
          ? matchedGame.playDurationSeconds
          : null;

    const eventTimestamp = rec.platinumEarnedAt ?? rec.lastTrophyEarnedAt;

    return {
      npCommunicationId: rec.npCommunicationId,
      name: rec.name,
      platform: rec.platform,
      imageUrl: resolvedImage,
      platinumEarnedAt: rec.platinumEarnedAt,
      autopopDateFormatted: formatIsoTimestampDatePt(eventTimestamp),
      playDurationSeconds,
      playDurationFormatted: formatPlaytimePt(playDurationSeconds),
      durationSeconds: rec.durationSeconds,
      autopopReason: rec.autopopReason,
      autopopNote: rec.autopopNote,
      earnedTrophiesCount: rec.earnedGroupTrophies,
    };
  });
}

function formatIntPt(value: number): string {
  return Math.round(value).toLocaleString("pt-BR");
}

function formatDecimalPt(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function buildLifeCounter(
  latestSnapshot: PlayerDailySnapshot,
  yesterdaySeconds: number
): DashboardLifeCounter {
  const totalSeconds = latestSnapshot.games.reduce(
    (sum, game) =>
      sum +
      (Number.isFinite(game.playDurationSeconds)
        ? Math.max(0, game.playDurationSeconds)
        : 0),
    0
  );
  const totalHours = totalSeconds / 3600;
  const continuousDays = totalHours / 24;

  return {
    totalSeconds,
    totalHours,
    totalHoursFormatted: `${formatIntPt(totalHours)} h`,
    continuousDays,
    continuousDaysFormatted: `${formatIntPt(continuousDays)} dias`,
    continuousYearsFormatted: `${formatDecimalPt(continuousDays / 365.25)} anos`,
    // 8 h por dia útil, 260 dias úteis por ano.
    workYearsFormatted: `${formatDecimalPt(totalHours / (8 * 260))} anos`,
    yesterdaySeconds,
    yesterdayFormatted: formatDurationPt(yesterdaySeconds),
    gamesCount: latestSnapshot.games.length,
  };
}

function trophyCountTotal(counts: {
  bronze: number;
  silver: number;
  gold: number;
  platinum: number;
}): number {
  return counts.bronze + counts.silver + counts.gold + counts.platinum;
}

function formatAbandonedLabel(days: number): string {
  if (days < 60) return `há ${days} dias`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `há ${months} meses`;
  const years = days / 365.25;
  return `há ${formatDecimalPt(years)} anos`;
}

/**
 * Cemitério dos Dropados, calculado só com os snapshots do repositório.
 * Dropado = progresso de troféus abaixo de 100% e nenhuma atividade nos
 * últimos 30 dias contados da captura do snapshot mais recente. Atividade é
 * o sinal mais recente entre a última atualização da lista de troféus e a
 * última sessão registrada do jogo de mesmo nome — jogar sem ganhar troféu
 * também conta como atividade e tira o jogo do cemitério.
 */
function buildCemetery(
  latestSnapshot: PlayerDailySnapshot,
  gameImageMap: Map<string, string>
): DashboardCemetery {
  const reference = new Date(latestSnapshot.capturedAt);
  const referenceMs = Number.isNaN(reference.getTime())
    ? parseIsoDateUtc(latestSnapshot.date).getTime()
    : reference.getTime();
  const cutoffMs = referenceMs - 30 * 24 * 3600 * 1000;

  const lastPlayedByName = new Map<string, number>();
  for (const game of latestSnapshot.games) {
    if (!game.lastPlayedDateTime) continue;
    const playedMs = new Date(game.lastPlayedDateTime).getTime();
    if (Number.isNaN(playedMs)) continue;
    const key = normalizeTitleName(game.name);
    if (playedMs > (lastPlayedByName.get(key) ?? 0)) {
      lastPlayedByName.set(key, playedMs);
    }
  }

  const titles = latestSnapshot.trophies?.titles ?? [];
  const incomplete = titles.filter((title) => title.progress < 100);
  const games: DashboardDroppedGame[] = [];
  let activeIncomplete = 0;

  for (const title of incomplete) {
    const trophyMs = new Date(title.lastUpdatedDateTime).getTime();
    const playedMs = lastPlayedByName.get(normalizeTitleName(title.name)) ?? 0;
    const lastActivityMs = Math.max(
      Number.isNaN(trophyMs) ? 0 : trophyMs,
      playedMs
    );

    if (lastActivityMs > cutoffMs) {
      activeIncomplete += 1;
      continue;
    }

    const earnedTrophies = trophyCountTotal(title.earnedTrophies);
    const definedTrophies = trophyCountTotal(title.definedTrophies);
    const abandonedDays = Math.max(
      0,
      Math.floor((referenceMs - lastActivityMs) / (24 * 3600 * 1000))
    );
    const lastActivityAt = new Date(lastActivityMs).toISOString();

    games.push({
      npCommunicationId: title.npCommunicationId,
      name: title.name,
      platform: title.platform,
      imageUrl:
        title.iconUrl || gameImageMap.get(normalizeTitleName(title.name)),
      progress: title.progress,
      earnedTrophies,
      definedTrophies,
      missingTrophies: Math.max(0, definedTrophies - earnedTrophies),
      lastActivityAt,
      lastActivityDateFormatted:
        formatIsoTimestampDatePt(lastActivityAt) ?? "—",
      abandonedDays,
      abandonedLabel: formatAbandonedLabel(abandonedDays),
    });
  }

  games.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

  return {
    totalDropped: games.length,
    totalIncomplete: incomplete.length,
    activeIncomplete,
    oneTrophyAway: games.filter((game) => game.missingTrophies === 1).length,
    referenceDateFormatted:
      formatIsoTimestampDatePt(latestSnapshot.capturedAt) ??
      formatDateMeta(latestSnapshot.date).formattedDate,
    games,
  };
}

export function buildDashboardDataFromSnapshots(
  rawSnapshots: PlayerDailySnapshot[],
  options?: { previewMood?: MoodKey; platinumCache?: PlatinumCacheFile | null }
): DashboardData {
  if (rawSnapshots.length === 0) {
    throw new Error(
      "Nenhum snapshot disponível para construir os dados do dashboard."
    );
  }

  // Deduplica por data e ordena cronologicamente
  const byDate = new Map<string, PlayerDailySnapshot>();
  for (const snap of rawSnapshots) {
    byDate.set(snap.date, snap);
  }
  const sorted = [...byDate.values()].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const latestSnapshot = sorted[sorted.length - 1];
  const gameImageMap = buildGameImageLookup(latestSnapshot.games);
  const vault = buildVault(latestSnapshot);

  const isBaselineOnly = sorted.length < 2;
  let trackedDaysAsc: DashboardDay[] = [];

  if (!isBaselineOnly) {
    const report = buildActivityReport(sorted);
    trackedDaysAsc = report.days.map((activity) =>
      buildDashboardDay(activity, byDate.get(activity.date), gameImageMap)
    );
  }

  const allTrackedDaysDesc = [...trackedDaysAsc].reverse();
  const fallbackAnchorDate = addDaysUtc(latestSnapshot.date, -1);
  const weeks = buildWeeks(trackedDaysAsc, fallbackAnchorDate);
  const personalRecord = buildPersonalRecord(allTrackedDaysDesc);
  const fastestPlatinums = buildFastestPlatinums(
    options?.platinumCache,
    gameImageMap,
    5
  );
  const autopopPlatinums = buildAutopopPlatinums(
    options?.platinumCache,
    latestSnapshot.games,
    gameImageMap
  );
  const rssPreviewItems = buildRssPreviewItems(allTrackedDaysDesc);
  const lifeCounter = buildLifeCounter(
    latestSnapshot,
    allTrackedDaysDesc[0]?.totalDeltaSeconds ?? 0
  );
  const cemetery = buildCemetery(latestSnapshot, gameImageMap);

  let hero: DashboardHero;
  if (allTrackedDaysDesc.length > 0) {
    hero = buildHeroFromDay(allTrackedDaysDesc[0], vault.trophies.platinum);
  } else {
    const baselinePrimary = pickPreviewPrimaryGame(latestSnapshot);
    hero = {
      date: fallbackAnchorDate,
      mood: "chill",
      moodLabel: "Jogatina Tranquila",
      bannerSlot: "chill",
      bannerUrl: "/api/banner/chill",
      headline: "Ontem Jotinha jogou 0 h",
      totalDeltaSeconds: 0,
      roundedHours: 0,
      durationFormatted: "0m",
      subtitle: "Primeiro snapshot coletado — aguardando próximo ciclo diário",
      primaryGame: baselinePrimary,
    };
  }

  const isPreviewMode = Boolean(options?.previewMood);
  if (options?.previewMood) {
    hero = applyPreviewMood(
      hero,
      options.previewMood,
      latestSnapshot,
      gameImageMap,
      vault
    );
  }

  return {
    onlineId: latestSnapshot.onlineId,
    accountId: latestSnapshot.accountId,
    latestCapturedAt: latestSnapshot.capturedAt,
    isBaselineOnly,
    isPreviewMode,
    hero,
    weeks,
    allTrackedDaysDesc,
    personalRecord,
    vault,
    fastestPlatinums,
    autopopPlatinums,
    lifeCounter,
    cemetery,
    rssPreviewItems,
  };
}

export async function loadDashboardData(options?: {
  player?: string;
  snapshotsDir?: string;
  platinumsDir?: string;
  previewMood?: MoodKey;
}): Promise<DashboardData> {
  const snapshotsDir =
    options?.snapshotsDir ?? path.join(process.cwd(), "data", "snapshots");
  const platinumsDir =
    options?.platinumsDir ?? path.join(process.cwd(), "data", "platinums");
  const store = new FileSnapshotStore(snapshotsDir);

  let player = options?.player?.trim() || process.env.PSN_ONLINE_ID?.trim();
  if (!player) {
    const players = await store.listPlayers();
    player = players[0];
  }

  if (!player) {
    throw new Error(
      `Nenhum jogador encontrado em ${snapshotsDir}. Configure PSN_ONLINE_ID ou colete ao menos 1 snapshot.`
    );
  }

  const snapshots = await store.listSnapshots(player);
  if (snapshots.length === 0) {
    throw new Error(
      `Nenhum snapshot encontrado para o jogador "${player}" em ${snapshotsDir}.`
    );
  }

  const platinumCache = await loadPlatinumCache(player, platinumsDir);

  return buildDashboardDataFromSnapshots(snapshots, {
    previewMood: options?.previewMood,
    platinumCache,
  });
}
