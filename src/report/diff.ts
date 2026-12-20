import type {
  DailyActivity,
  DailyGameDelta,
  DailyTrophyTitleDelta,
  GameSnapshot,
  GameSummary,
  PlayerActivityReport,
  PlayerDailySnapshot,
  TrophyCounts,
  TrophyTitleSnapshot,
} from "../storage/types.js";

export interface BuildReportOptions {
  from?: string; // YYYY-MM-DD (inclusive)
  to?: string; // YYYY-MM-DD (inclusive)
}

function emptyTrophies(): TrophyCounts {
  return { bronze: 0, silver: 0, gold: 0, platinum: 0 };
}

function sumTrophies(counts: TrophyCounts): number {
  return counts.bronze + counts.silver + counts.gold + counts.platinum;
}

function addTrophies(target: TrophyCounts, delta: TrophyCounts): void {
  target.bronze += delta.bronze;
  target.silver += delta.silver;
  target.gold += delta.gold;
  target.platinum += delta.platinum;
}

function diffTrophyCounts(curr: TrophyCounts, prev?: TrophyCounts): TrophyCounts {
  if (!prev) {
    return {
      bronze: Math.max(0, curr.bronze),
      silver: Math.max(0, curr.silver),
      gold: Math.max(0, curr.gold),
      platinum: Math.max(0, curr.platinum),
    };
  }
  return {
    bronze: Math.max(0, curr.bronze - prev.bronze),
    silver: Math.max(0, curr.silver - prev.silver),
    gold: Math.max(0, curr.gold - prev.gold),
    platinum: Math.max(0, curr.platinum - prev.platinum),
  };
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
        `O 1º dia serve como baseline; a partir do 2º dia o relatório já exibe o tempo jogado, sessões e troféus.`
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

    // Diff de jogos / horas / sessões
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
          imageUrl: currGame.imageUrl,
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

    // Diff de troféus (quando ambos os snapshots possuem dados de troféus)
    const dayTrophyDelta = emptyTrophies();
    const trophyGains: DailyTrophyTitleDelta[] = [];

    if (prev.trophies && curr.trophies) {
      const prevTrophyMap = new Map<string, TrophyTitleSnapshot>();
      for (const t of prev.trophies.titles) {
        prevTrophyMap.set(t.npCommunicationId, t);
      }

      for (const currTitle of curr.trophies.titles) {
        const prevTitle = prevTrophyMap.get(currTitle.npCommunicationId);
        const delta = diffTrophyCounts(currTitle.earnedTrophies, prevTitle?.earnedTrophies);
        const totalDelta = sumTrophies(delta);

        if (totalDelta > 0) {
          addTrophies(dayTrophyDelta, delta);
          trophyGains.push({
            npCommunicationId: currTitle.npCommunicationId,
            name: currTitle.name,
            platform: currTitle.platform,
            iconUrl: currTitle.iconUrl,
            deltaTrophies: delta,
            totalDelta,
            progressBefore: prevTitle ? prevTitle.progress : 0,
            progressAfter: currTitle.progress,
            isNewTitle: !prevTitle,
          });
        }
      }

      trophyGains.sort((a, b) => b.totalDelta - a.totalDelta || a.name.localeCompare(b.name));
    }

    allDays.push({
      date: curr.date,
      previousDate: prev.date,
      gapDays: diffCalendarDays(prev.date, curr.date),
      totalDeltaSeconds,
      totalDeltaSessions,
      games: gameDeltas,
      deltaTrophies: dayTrophyDelta,
      totalDeltaTrophies: sumTrophies(dayTrophyDelta),
      trophyGains,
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
  const totalTrophiesEarned = emptyTrophies();

  for (const day of filteredDays) {
    totalSeconds += day.totalDeltaSeconds;
    totalSessions += day.totalDeltaSessions;
    addTrophies(totalTrophiesEarned, day.deltaTrophies);

    if (day.totalDeltaSeconds > 0 || day.totalDeltaSessions > 0 || day.totalDeltaTrophies > 0) {
      activeDays += 1;
    }

    for (const game of day.games) {
      const existing = gameSummaryMap.get(game.titleId);
      if (existing) {
        existing.totalSeconds += game.deltaSeconds;
        existing.totalSessions += game.deltaSessions;
        existing.daysPlayed += 1;
        existing.name = game.name;
        existing.imageUrl = game.imageUrl || existing.imageUrl;
      } else {
        gameSummaryMap.set(game.titleId, {
          titleId: game.titleId,
          name: game.name,
          category: game.category,
          imageUrl: game.imageUrl,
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
    totalTrophiesEarned,
    totalTrophiesCount: sumTrophies(totalTrophiesEarned),
    latestTrophySummary: latest.trophies?.summary,
    days: filteredDays,
    topGames,
  };
}
