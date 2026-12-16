import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildActivityReport } from "../src/report/diff.js";
import { generateHtmlReport } from "../src/report/generateHtml.js";
import type { PlayerDailySnapshot } from "../src/storage/types.js";

function makeSnapshot(
  date: string,
  games: Array<{ titleId: string; name: string; seconds: number; sessions: number }>
): PlayerDailySnapshot {
  return {
    schemaVersion: 1,
    date,
    capturedAt: `${date}T07:00:00.000Z`,
    onlineId: "TestPlayer",
    accountId: "999888777",
    totalGames: games.length,
    games: games.map((g) => ({
      titleId: g.titleId,
      name: g.name,
      category: "ps5_native_game",
      playDurationIso: `PT${g.seconds}S`,
      playDurationSeconds: g.seconds,
      playCount: g.sessions,
      firstPlayedDateTime: "2026-01-01T00:00:00Z",
      lastPlayedDateTime: `${date}T02:00:00Z`,
    })),
  };
}

describe("buildActivityReport", () => {
  it("calcula diff diário, jogo novo, dia sem atividade e gap de dias", () => {
    const snapshots: PlayerDailySnapshot[] = [
      // Dia 1: baseline
      makeSnapshot("2026-12-10", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 36000, sessions: 10 },
      ]),
      // Dia 2: jogou 2h de Elden Ring (2 sessões) + começou Hades (1h, 1 sessão)
      makeSnapshot("2026-12-11", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 43200, sessions: 12 },
        { titleId: "PPSA002", name: "Hades", seconds: 3600, sessions: 1 },
      ]),
      // Dia 3: não jogou nada
      makeSnapshot("2026-12-12", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 43200, sessions: 12 },
        { titleId: "PPSA002", name: "Hades", seconds: 3600, sessions: 1 },
      ]),
      // Dia 5 (gap de 2 dias): jogou 30m de Hades (1 sessão)
      makeSnapshot("2026-12-14", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 43200, sessions: 12 },
        { titleId: "PPSA002", name: "Hades", seconds: 5400, sessions: 2 },
      ]),
    ];

    const report = buildActivityReport(snapshots);

    assert.equal(report.baselineDate, "2026-12-10");
    assert.equal(report.startDate, "2026-12-11");
    assert.equal(report.endDate, "2026-12-14");
    assert.equal(report.totalTrackedDays, 3);
    assert.equal(report.activeDays, 2);
    assert.equal(report.totalSeconds, 7200 + 3600 + 1800);
    assert.equal(report.totalSessions, 4);

    // Dia 2026-12-11
    const day1 = report.days[0];
    assert.equal(day1.date, "2026-12-11");
    assert.equal(day1.gapDays, 1);
    assert.equal(day1.games.length, 2);
    assert.equal(day1.games[0].name, "Elden Ring");
    assert.equal(day1.games[0].deltaSeconds, 7200);
    assert.equal(day1.games[0].deltaSessions, 2);
    assert.equal(day1.games[1].name, "Hades");
    assert.equal(day1.games[1].isNewTitle, true);

    // Dia 2026-12-12 (sem jogo)
    const day2 = report.days[1];
    assert.equal(day2.totalDeltaSeconds, 0);
    assert.equal(day2.games.length, 0);

    // Dia 2026-12-14 (gap de 2 dias)
    const day3 = report.days[2];
    assert.equal(day3.gapDays, 2);
    assert.equal(day3.totalDeltaSeconds, 1800);
    assert.equal(day3.totalDeltaSessions, 1);

    // Top games
    assert.equal(report.topGames[0].name, "Elden Ring");
    assert.equal(report.topGames[0].totalSeconds, 7200);
    assert.equal(report.topGames[1].name, "Hades");
    assert.equal(report.topGames[1].daysPlayed, 2);

    // Valida que o HTML é gerado sem erros
    const html = generateHtmlReport(report);
    assert.ok(html.includes("Relatório de Atividade PSN — TestPlayer"));
    assert.ok(html.includes("Elden Ring"));
    assert.ok(html.includes("Hades"));
  });

  it("calcula diff diário de troféus por jogo e totais", () => {
    const day1: PlayerDailySnapshot = {
      ...makeSnapshot("2026-12-10", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 36000, sessions: 10 },
      ]),
      trophies: {
        summary: {
          trophyLevel: 210,
          progress: 40,
          tier: 3,
          earnedTrophies: { bronze: 100, silver: 30, gold: 10, platinum: 2 },
          totalEarned: 142,
        },
        totalTitles: 1,
        titles: [
          {
            npCommunicationId: "NPWR001_00",
            npServiceName: "trophy2",
            name: "Elden Ring",
            platform: "PS5",
            progress: 80,
            definedTrophies: { bronze: 24, silver: 14, gold: 3, platinum: 1 },
            earnedTrophies: { bronze: 20, silver: 12, gold: 2, platinum: 0 },
            lastUpdatedDateTime: "2026-12-10T01:00:00Z",
          },
        ],
      },
    };

    const day2: PlayerDailySnapshot = {
      ...makeSnapshot("2026-12-11", [
        { titleId: "PPSA001", name: "Elden Ring", seconds: 43200, sessions: 11 },
      ]),
      trophies: {
        summary: {
          trophyLevel: 211,
          progress: 15,
          tier: 3,
          earnedTrophies: { bronze: 102, silver: 31, gold: 11, platinum: 3 },
          totalEarned: 147,
        },
        totalTitles: 2,
        titles: [
          {
            npCommunicationId: "NPWR001_00",
            npServiceName: "trophy2",
            name: "Elden Ring",
            platform: "PS5",
            progress: 100,
            definedTrophies: { bronze: 24, silver: 14, gold: 3, platinum: 1 },
            earnedTrophies: { bronze: 21, silver: 13, gold: 3, platinum: 1 },
            lastUpdatedDateTime: "2026-12-11T02:00:00Z",
          },
          {
            npCommunicationId: "NPWR002_00",
            npServiceName: "trophy2",
            name: "Hades",
            platform: "PS5",
            progress: 5,
            definedTrophies: { bronze: 38, silver: 7, gold: 4, platinum: 1 },
            earnedTrophies: { bronze: 1, silver: 0, gold: 0, platinum: 0 },
            lastUpdatedDateTime: "2026-12-11T03:00:00Z",
          },
        ],
      },
    };

    const report = buildActivityReport([day1, day2]);

    assert.equal(report.totalTrophiesCount, 5);
    assert.deepEqual(report.totalTrophiesEarned, {
      bronze: 2,
      silver: 1,
      gold: 1,
      platinum: 1,
    });
    assert.equal(report.latestTrophySummary?.trophyLevel, 211);
    assert.equal(report.days[0].trophyGains.length, 2);
    assert.equal(report.days[0].trophyGains[0].name, "Elden Ring");
    assert.equal(report.days[0].trophyGains[0].progressBefore, 80);
    assert.equal(report.days[0].trophyGains[0].progressAfter, 100);
    assert.equal(report.days[0].trophyGains[1].name, "Hades");
    assert.equal(report.days[0].trophyGains[1].isNewTitle, true);

    const html = generateHtmlReport(report);
    assert.ok(html.includes("Troféus no Período"));
    assert.ok(html.includes("80% → 100%"));
  });

  it("falha com mensagem clara se houver menos de 2 snapshots", () => {
    assert.throws(
      () =>
        buildActivityReport([
          makeSnapshot("2026-12-10", [
            { titleId: "PPSA001", name: "Elden Ring", seconds: 3600, sessions: 1 },
          ]),
        ]),
      /pelo menos 2 snapshots/i
    );
  });
});
