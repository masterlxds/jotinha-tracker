export type MoodKey = "chill" | "grind" | "marathon" | "plat";
export type MoodLabel =
  | "Jogatina Tranquila"
  | "Grind"
  | "Maratona"
  | "Parabéns pela platina";

export interface DashboardGameEntry {
  titleId: string;
  name: string;
  category: string;
  platformLabel: string;
  imageUrl?: string;
  deltaSeconds: number;
  deltaSessions: number;
}

export interface DashboardPlatinumGain {
  npCommunicationId: string;
  name: string;
  platform: string;
  imageUrl?: string;
  platinumNumber?: number;
}

export interface DashboardDay {
  date: string;
  dayOfWeekShort: string;
  dayMonth: string;
  fullLabel: string;
  capturedAt?: string;
  isTracked: boolean;
  totalDeltaSeconds: number;
  roundedHours: number;
  totalDeltaSessions: number;
  mood: MoodKey;
  moodLabel: MoodLabel;
  bannerUrl: string;
  hasPlatinum: boolean;
  platinumGames: DashboardPlatinumGain[];
  games: DashboardGameEntry[];
  deltaTrophies: { bronze: number; silver: number; gold: number; platinum: number };
}

export interface DashboardWeek {
  id: string;
  weekStart: string;
  weekEnd: string;
  rangeLabel: string;
  totalWeekSeconds: number;
  activeDaysCount: number;
  maxScaleHours: number;
  days: DashboardDay[];
}

export interface DashboardHero {
  date: string;
  mood: MoodKey;
  moodLabel: MoodLabel;
  bannerSlot: MoodKey;
  bannerUrl: string;
  headline: string;
  totalDeltaSeconds: number;
  roundedHours: number;
  durationFormatted: string;
  subtitle: string;
  primaryGame?: {
    name: string;
    platformLabel: string;
    imageUrl?: string;
  };
  platinumGain?: {
    name: string;
    platformLabel: string;
    imageUrl?: string;
    platinumNumber: number;
    initialMessageIndex: number;
  };
}

export interface DashboardPersonalRecord {
  date: string;
  formattedDate: string;
  dayOfWeekShort: string;
  totalDeltaSeconds: number;
  durationFormatted: string;
  roundedHours: number;
  primaryGameName: string;
  primaryGamePlatform: string;
  primaryGameImageUrl?: string;
  extraGamesCount: number;
}

export interface DashboardVaultGame {
  titleId: string;
  name: string;
  platformLabel: string;
  imageUrl?: string;
  totalSeconds: number;
  hoursFormatted: string;
}

export interface DashboardVault {
  onlineId: string;
  accountId: string;
  totalLibraryGames: number;
  trophyLevel: number;
  trophies: {
    platinum: number;
    gold: number;
    silver: number;
    bronze: number;
    total: number;
  };
  mostPlayedGames: DashboardVaultGame[];
}

export interface DashboardFastestPlatinum {
  rank: number;
  npCommunicationId: string;
  name: string;
  platform: string;
  imageUrl?: string;
  durationSeconds: number;
  durationFormatted: string;
  platinumEarnedAt: string | null;
  platinumDateFormatted: string | null;
  earnedTrophiesCount: number;
}

export interface DashboardAutopopPlatinum {
  npCommunicationId: string;
  name: string;
  platform: string;
  imageUrl?: string;
  platinumEarnedAt: string | null;
  autopopDateFormatted: string | null;
  playDurationSeconds: number | null;
  playDurationFormatted: string;
  durationSeconds: number | null;
  autopopReason?: string;
  autopopNote?: string;
  earnedTrophiesCount: number;
}

export interface DashboardLifeCounter {
  totalSeconds: number;
  totalHours: number;
  totalHoursFormatted: string;
  continuousDays: number;
  continuousDaysFormatted: string;
  continuousYearsFormatted: string;
  workYearsFormatted: string;
  yesterdaySeconds: number;
  yesterdayFormatted: string;
  gamesCount: number;
}

export interface DashboardDroppedGame {
  npCommunicationId: string;
  name: string;
  platform: string;
  imageUrl?: string;
  progress: number;
  earnedTrophies: number;
  definedTrophies: number;
  missingTrophies: number;
  lastActivityAt: string;
  lastActivityDateFormatted: string;
  abandonedDays: number;
  abandonedLabel: string;
}

export interface DashboardCemetery {
  totalDropped: number;
  totalIncomplete: number;
  activeIncomplete: number;
  oneTrophyAway: number;
  referenceDateFormatted: string;
  games: DashboardDroppedGame[];
}

export interface RssPreviewItem {
  date: string;
  pubDateFormatted: string;
  title: string;
  summary: string;
  hasPlatinum: boolean;
}

export interface DashboardData {
  onlineId: string;
  accountId: string;
  latestCapturedAt: string;
  isBaselineOnly: boolean;
  isPreviewMode: boolean;
  hero: DashboardHero;
  weeks: DashboardWeek[];
  allTrackedDaysDesc: DashboardDay[];
  personalRecord: DashboardPersonalRecord | null;
  vault: DashboardVault;
  fastestPlatinums: DashboardFastestPlatinum[];
  autopopPlatinums: DashboardAutopopPlatinum[];
  lifeCounter: DashboardLifeCounter;
  cemetery: DashboardCemetery;
  rssPreviewItems: RssPreviewItem[];
}

export interface ChairThermometerState {
  pct: number;
  headline: string;
  status: string;
  tier: "cold" | "warm" | "hot" | "critical";
}

export interface TouchGrassState {
  pct: number;
  badge: string;
  status: string;
  weekDurationFormatted: string;
}

export function formatDurationPt(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return "0m";
  }
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes <= 0) {
    return "0m";
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export function formatPlatinumSpeedPt(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0s";
  }
  const s = Math.round(totalSeconds);
  if (s < 60) {
    return `${s}s`;
  }
  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  }
  if (s < 86400) {
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    return `${hours}h ${String(mins).padStart(2, "0")}m`;
  }
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

export function formatPlaytimePt(
  totalSeconds: number | null | undefined
): string {
  if (
    totalSeconds === null ||
    totalSeconds === undefined ||
    !Number.isFinite(totalSeconds) ||
    totalSeconds < 0
  ) {
    return "Indisponível";
  }
  const s = Math.round(totalSeconds);
  if (s === 0) {
    return "0m";
  }
  if (s < 60) {
    return `${s}s`;
  }
  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  }
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function formatAutopopTileSpeedPt(
  durationSeconds: number | null,
  reason?: string
): string | null {
  const trimmed = reason?.trim();
  if (typeof durationSeconds === "number" && durationSeconds > 600 && trimmed) {
    const burstMatch = trimmed.match(/(\d+)\s+rajadas?\s+de\s+(\d+)\s*s\b/i);
    if (burstMatch) {
      return `${burstMatch[1]}×${burstMatch[2]}s`;
    }
    const singleBurstMatch = trimmed.match(/(\d+)\s*trof[eé]us?\s+em\s+(\d+)\s*s\b/i);
    if (singleBurstMatch) {
      return `${singleBurstMatch[2]}s`;
    }
    if (/^loja\b/i.test(trimmed)) {
      return "Loja";
    }
    if (/^save\s+scum\b/i.test(trimmed)) {
      return "Save";
    }
  }
  if (typeof durationSeconds === "number") {
    return formatPlatinumSpeedPt(durationSeconds);
  }
  return null;
}

export function formatAutopopReasonPt(
  reason?: string,
  earnedTrophiesCount?: number,
  durationSeconds?: number | null
): string | null {
  const trimmed = reason?.trim();
  const useNumericSummary =
    typeof earnedTrophiesCount === "number" &&
    earnedTrophiesCount > 0 &&
    typeof durationSeconds === "number" &&
    Number.isFinite(durationSeconds) &&
    durationSeconds >= 0 &&
    (durationSeconds <= 600 || !trimmed);

  if (useNumericSummary) {
    const s = Math.round(durationSeconds);
    if (s < 60) {
      return `${earnedTrophiesCount} troféus em ${s} ${
        s === 1 ? "segundo" : "segundos"
      }`;
    }
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${earnedTrophiesCount} troféus em ${mins}m ${String(secs).padStart(
      2,
      "0"
    )}s`;
  }
  if (!trimmed) return null;
  const expanded = trimmed.replace(
    /(?<!\dm\s)\b(\d+)\s*s\b/gi,
    (_, num: string) => {
      return `${num} ${num === "1" ? "segundo" : "segundos"}`;
    }
  );
  return expanded.charAt(0).toUpperCase() + expanded.slice(1);
}

export function computeChairThermometer(daySeconds: number): ChairThermometerState {
  const safeSeconds = Number.isFinite(daySeconds) ? Math.max(0, daySeconds) : 0;
  const dayHours = safeSeconds / 3600;
  const pct =
    dayHours <= 0 ? 18 : Math.min(100, Math.round(22 + (dayHours / 7.5) * 78));

  if (pct <= 30) {
    return {
      pct,
      headline: `${pct}% Frio`,
      status: "Frio / Em repouso",
      tier: "cold",
    };
  }
  if (pct <= 60) {
    return {
      pct,
      headline: `${pct}% Aquecido`,
      status: "Morno · Espuma confortável",
      tier: "warm",
    };
  }
  if (pct <= 84) {
    return {
      pct,
      headline: `${pct}% Aquecido`,
      status: "Quente · Risco de marca permanente",
      tier: "hot",
    };
  }
  return {
    pct,
    headline: `${pct}% Aquecido`,
    status: "Pelando · Risco de Fusão 🔥",
    tier: "critical",
  };
}

export function computeTouchGrass(weekSeconds: number): TouchGrassState {
  const safeSeconds = Number.isFinite(weekSeconds) ? Math.max(0, weekSeconds) : 0;
  const weekHours = safeSeconds / 3600;
  const pct = Math.max(5, Math.min(100, Math.round(100 - (weekHours / 35) * 95)));
  const weekDurationFormatted = formatDurationPt(safeSeconds);

  if (pct <= 39) {
    return {
      pct,
      badge: "Modo Vampiro",
      status:
        "Status: Fotossíntese comprometida! Recomendado 15 min de calçada 🧛‍♂️",
      weekDurationFormatted,
    };
  }
  if (pct <= 59) {
    return {
      pct,
      badge: "Alerta Solar",
      status:
        "Status: Alerta âmbar — a janela foi aberta pela última vez na terça ☀️",
      weekDurationFormatted,
    };
  }
  return {
    pct,
    badge: "Vitamina D: OK",
    status:
      "Status: Ainda reconhece uma árvore e sente cheiro de grama 🌳✨",
    weekDurationFormatted,
  };
}
