export interface TrophyCounts {
  bronze: number;
  silver: number;
  gold: number;
  platinum: number;
}

export interface TrophyProfileSummary {
  trophyLevel: number;
  progress: number;
  tier: number;
  earnedTrophies: TrophyCounts;
  totalEarned: number;
}

export interface TrophyTitleSnapshot {
  npCommunicationId: string;
  npServiceName: "trophy" | "trophy2";
  name: string;
  platform: string;
  iconUrl?: string;
  progress: number;
  definedTrophies: TrophyCounts;
  earnedTrophies: TrophyCounts;
  lastUpdatedDateTime: string;
}

export interface PlayerTrophiesSnapshot {
  summary: TrophyProfileSummary;
  totalTitles: number;
  titles: TrophyTitleSnapshot[];
}

export interface GameSnapshot {
  titleId: string;
  name: string;
  category: string;
  imageUrl?: string;
  playDurationIso: string;
  playDurationSeconds: number;
  playCount: number;
  firstPlayedDateTime: string | null;
  lastPlayedDateTime: string | null;
}

export interface PlayerDailySnapshot {
  schemaVersion: 1;
  date: string; // YYYY-MM-DD no fuso configurado (padrão America/Sao_Paulo)
  capturedAt: string; // ISO UTC timestamp
  onlineId: string;
  accountId: string;
  totalGames: number;
  games: GameSnapshot[];
  trophies?: PlayerTrophiesSnapshot;
}

export interface DailyGameDelta {
  titleId: string;
  name: string;
  category: string;
  imageUrl?: string;
  deltaSeconds: number;
  deltaSessions: number;
  isNewTitle: boolean;
  totalSecondsAfter: number;
  totalSessionsAfter: number;
}

export interface DailyTrophyTitleDelta {
  npCommunicationId: string;
  name: string;
  platform: string;
  iconUrl?: string;
  deltaTrophies: TrophyCounts;
  totalDelta: number;
  progressBefore: number;
  progressAfter: number;
  isNewTitle: boolean;
}

export interface DailyActivity {
  date: string;
  previousDate: string;
  gapDays: number;
  totalDeltaSeconds: number;
  totalDeltaSessions: number;
  games: DailyGameDelta[];
  deltaTrophies: TrophyCounts;
  totalDeltaTrophies: number;
  trophyGains: DailyTrophyTitleDelta[];
}

export interface GameSummary {
  titleId: string;
  name: string;
  category: string;
  imageUrl?: string;
  totalSeconds: number;
  totalSessions: number;
  daysPlayed: number;
}

export interface PlayerActivityReport {
  onlineId: string;
  accountId: string;
  baselineDate: string;
  startDate: string;
  endDate: string;
  snapshotCount: number;
  totalTrackedDays: number;
  activeDays: number;
  totalSeconds: number;
  totalSessions: number;
  averageSecondsPerTrackedDay: number;
  averageSecondsPerActiveDay: number;
  totalTrophiesEarned: TrophyCounts;
  totalTrophiesCount: number;
  latestTrophySummary?: TrophyProfileSummary;
  days: DailyActivity[];
  topGames: GameSummary[];
}

export interface PlatinumTimingRecord {
  npCommunicationId: string;
  npServiceName: "trophy" | "trophy2";
  name: string;
  platform: string;
  iconUrl?: string;
  trophyGroupId: "default" | "all";
  totalGroupTrophies: number;
  earnedGroupTrophies: number;
  missingTimestampCount: number;
  firstTrophyEarnedAt: string | null;
  platinumEarnedAt: string | null;
  lastTrophyEarnedAt: string | null;
  durationSeconds: number | null;
  spanToLastTrophySeconds: number | null;
  isReliable: boolean;
  isLikelyAutopop: boolean;
  autopopReason?: string;
  autopopNote?: string;
  matchedPlayDurationSeconds?: number;
  fetchedAt: string;
}

export interface PlatinumCacheFile {
  schemaVersion: 1;
  onlineId: string;
  accountId: string;
  trophyGroupId: "default" | "all";
  updatedAt: string;
  platinums: Record<string, PlatinumTimingRecord>;
}
