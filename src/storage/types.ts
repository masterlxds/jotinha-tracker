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
}

export interface DailyGameDelta {
  titleId: string;
  name: string;
  category: string;
  deltaSeconds: number;
  deltaSessions: number;
  isNewTitle: boolean;
  totalSecondsAfter: number;
  totalSessionsAfter: number;
}

export interface DailyActivity {
  date: string;
  previousDate: string;
  gapDays: number;
  totalDeltaSeconds: number;
  totalDeltaSessions: number;
  games: DailyGameDelta[];
}

export interface GameSummary {
  titleId: string;
  name: string;
  category: string;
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
  days: DailyActivity[];
  topGames: GameSummary[];
}
