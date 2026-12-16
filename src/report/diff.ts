import type {
  DailyActivity,
  DailyGameDelta,
  GameSnapshot,
  GameSummary,
  PlayerActivityReport,
  PlayerDailySnapshot,
} from "../storage/types.js";

export interface BuildReportOptions {
  from?: string; // YYYY-MM-DD (inclusive)
  to?: string; // YYYY-MM-DD (inclusive)
}

function diffCalendarDays(prevDate: string, currDate: string): number {
  const prevMs = Date.parse(`${prevDate}T00:00:00Z`);
  const currMs = Date.parse(`${currDate}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(currMs)) {
    return 1;
  }
  return Math.max(1, Math.round((currMs - prevMs) / 86_400_000));
}

export function buildActivityReport(
  rawSnapshots: PlayerDailySnapshot[],
  options: BuildReportOptions = {}
): PlayerActivityReport {
  if (rawSnapshots.length < 2) {
    throw new Error(
      `São necessários pelo menos 2 snapshots para calcular o diff diário (encontrado(s): ${rawSnapshots.length}). ` +
        `O 1º dia serve como baseline; a partir do 2º dia o relatório já exibe o tempo jogado e sessões.`
    );
  }

  // Deduplica por data mantendo o último e ordena cronologicamente
  const byDate = new Map<string, PlayerDailySnapshot>();
  for (const snap of rawSnapshots) {
    byDate.set(snap.date, snap);
  }
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length < 2) {
    throw new Error(
      "São necessárias pelo menos 2 datas distintas de snapshot para calcular o diff."
    );
  }

  const allDays: DailyActivity[] = [];

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    const prevGamesMap = new Map<string, GameSnapshot>();
    for (const g of prev.games) {
      prevGamesMap.set(g.titleId, g);
    }

    const gameDeltas: DailyGameDelta[] = [];

    for (const currGame of curr.games) {
      const prevGame = prevGamesMap.get(currGame.titleId);
      const isNewTitle = !prevGame;

      const deltaSeconds = prevGame
        ? Math.max(0, currGame.playDurationSeconds - prevGame.playDurationSeconds)
        : Math.max(0, currGame.playDurationSeconds);

      const deltaSessions = prevGame
        ? Math.max(0, currGame.playCount - prevGame.playCount)
        : Math.max(0, currGame.playCount);

      if (deltaSeconds > 0 || deltaSessions > 0) {
        gameDeltas.push({
          titleId: currGame.titleId,
          name: currGame.name,
          category: currGame.category,
          deltaSeconds,
          deltaSessions,
          isNewTitle,
          totalSecondsAfter: currGame.playDurationSeconds,
          totalSessionsAfter: currGame.playCount,
        });
      }
    }

    gameDeltas.sort((a, b) => b.deltaSeconds - a.deltaSeconds || b.deltaSessions - a.deltaSessions);

    const totalDeltaSeconds = gameDeltas.reduce((sum, g) => sum + g.deltaSeconds, 0);
    const totalDeltaSessions = gameDeltas.reduce((sum, g) => sum + g.deltaSessions, 0);

    allDays.push({
      date: curr.date,
      previousDate: prev.date,
      gapDays: diffCalendarDays(prev.date, curr.date),
      totalDeltaSeconds,
      totalDeltaSessions,
      games: gameDeltas,
    });
  }

  const filteredDays = allDays.filter((day) => {
    if (options.from && day.date < options.from) return false;
    if (options.to && day.date > options.to) return false;
    return true;
  });

  if (filteredDays.length === 0) {
    throw new Error(
      `Nenhum dia encontrado no intervalo solicitado (from=${options.from ?? "*"}, to=${options.to ?? "*"}).`
    );
  }

  const gameSummaryMap = new Map<string, GameSummary>();
  let totalSeconds = 0;
  let totalSessions = 0;
  let activeDays = 0;

  for (const day of filteredDays) {
    totalSeconds += day.totalDeltaSeconds;
    totalSessions += day.totalDeltaSessions;
    if (day.totalDeltaSeconds > 0 || day.totalDeltaSessions > 0) {
      activeDays += 1;
    }

    for (const game of day.games) {
      const existing = gameSummaryMap.get(game.titleId);
      if (existing) {
        existing.totalSeconds += game.deltaSeconds;
        existing.totalSessions += game.deltaSessions;
        existing.daysPlayed += 1;
        existing.name = game.name;
      } else {
        gameSummaryMap.set(game.titleId, {
          titleId: game.titleId,
          name: game.name,
          category: game.category,
          totalSeconds: game.deltaSeconds,
          totalSessions: game.deltaSessions,
          daysPlayed: 1,
        });
      }
    }
  }

  const topGames = [...gameSummaryMap.values()].sort(
    (a, b) => b.totalSeconds - a.totalSeconds || b.totalSessions - a.totalSessions
  );

  const latest = sorted[sorted.length - 1];
  const totalTrackedDays = filteredDays.length;

  return {
    onlineId: latest.onlineId,
    accountId: latest.accountId,
    baselineDate: filteredDays[0].previousDate,
    startDate: filteredDays[0].date,
    endDate: filteredDays[filteredDays.length - 1].date,
    snapshotCount: sorted.length,
    totalTrackedDays,
    activeDays,
    totalSeconds,
    totalSessions,
    averageSecondsPerTrackedDay: Math.round(totalSeconds / totalTrackedDays),
    averageSecondsPerActiveDay: activeDays > 0 ? Math.round(totalSeconds / activeDays) : 0,
    days: filteredDays,
    topGames,
  };
}
