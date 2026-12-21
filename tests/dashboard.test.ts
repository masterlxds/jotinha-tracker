import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveBannerAsset } from "../src/dashboard/bannerAssets.js";
import {
  PLATINUM_MESSAGES,
  formatPlatinumMessage,
} from "../src/dashboard/platinumMessages.js";
import {
  formatAutopopReasonPt,
  formatAutopopTileSpeedPt,
} from "../src/dashboard/dashboardShared.js";
import {
  buildDashboardDataFromSnapshots,
  computeChairThermometer,
  computeTouchGrass,
  formatDurationPt,
  formatPlatinumSpeedPt,
  formatPlaytimePt,
  loadDashboardData,
  type MoodKey,
} from "../src/dashboard/buildDashboardData.js";
import type {
  PlatinumCacheFile,
  PlayerDailySnapshot,
} from "../src/storage/types.js";

const BANNED_TERMS = [
  "Ocean Drive Edition",
  "Regra:",
  "REGRA:",
  "Hours <=",
  "arredondado p/ cima",
  "arred.",
  "ceil",
  "demo",
  "DEMO",
  "REAL",
  "JOTINHA ZEROU A VIDA EM VICE CITY",
  "ZEROU A VIDA",
];

function makeSnapshot(
  date: string,
  games: Array<{
    titleId: string;
    name: string;
    category?: string;
    imageUrl?: string;
    seconds: number;
    sessions: number;
  }>,
  trophies?: PlayerDailySnapshot["trophies"]
): PlayerDailySnapshot {
  return {
    schemaVersion: 1,
    date,
    capturedAt: `${date}T07:17:00.000Z`,
    onlineId: "J-Gates1",
    accountId: "6705643528023865900",
    totalGames: games.length,
    games: games.map((g) => ({
      titleId: g.titleId,
      name: g.name,
      category: g.category ?? "ps5_native_game",
      imageUrl: g.imageUrl,
      playDurationIso: `PT${g.seconds}S`,
      playDurationSeconds: g.seconds,
      playCount: g.sessions,
      firstPlayedDateTime: "2026-01-01T00:00:00Z",
      lastPlayedDateTime: `${date}T02:00:00Z`,
    })),
    trophies,
  };
}

describe("bannerAssets", () => {
  it("resolve os 4 banners reais em assets/ de forma case-insensitive", async () => {
    const slots: MoodKey[] = ["chill", "grind", "marathon", "plat"];
    for (const slot of slots) {
      const asset = await resolveBannerAsset(slot);
      assert.ok(asset, `Esperava encontrar asset para slot ${slot}`);
      assert.equal(asset.slot, slot);
      assert.equal(asset.mimeType, "image/jpeg");
      assert.ok(asset.sizeBytes > 0);
    }

    assert.equal(await resolveBannerAsset("invalid-slot"), null);
    assert.equal(
      await resolveBannerAsset("chill", "/caminho/que/nao/existe"),
      null
    );

    const flash = await resolveBannerAsset("flash");
    assert.ok(flash, "Esperava encontrar asset para slot flash (Jota-Flash.png)");
    assert.equal(flash.slot, "flash");
    assert.equal(flash.mimeType, "image/png");
    assert.ok(flash.sizeBytes > 0);
  });

  it("suporta extensões .png e .webp case-insensitive", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "jotinha-banners-"));
    try {
      await fs.writeFile(path.join(tmpDir, "JOTA-01.PNG"), Buffer.from([1, 2, 3, 4]));
      await fs.writeFile(path.join(tmpDir, "jota-plat.WEBP"), Buffer.from([5, 6, 7]));

      const chill = await resolveBannerAsset("chill", tmpDir);
      assert.ok(chill);
      assert.equal(chill.mimeType, "image/png");
      assert.equal(chill.sizeBytes, 4);

      const plat = await resolveBannerAsset("plat", tmpDir);
      assert.ok(plat);
      assert.equal(plat.mimeType, "image/webp");
      assert.equal(plat.sizeBytes, 3);

      const missing = await resolveBannerAsset("grind", tmpDir);
      assert.equal(missing, null);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("platinumMessages", () => {
  it("possui exatamente 15 frases únicas sem nenhum termo banido", () => {
    assert.equal(PLATINUM_MESSAGES.length, 15);
    assert.equal(new Set(PLATINUM_MESSAGES).size, 15);

    for (const msg of PLATINUM_MESSAGES) {
      for (const banned of BANNED_TERMS) {
        assert.equal(
          msg.toLowerCase().includes(banned.toLowerCase()),
          false,
          `Frase não deve conter termo banido "${banned}": ${msg}`
        );
      }
    }
  });

  it("formata nome do jogo, número da platina e faz wrap-around seguro", () => {
    const msg0 = formatPlatinumMessage(0, "007 First Light", 285);
    assert.ok(msg0.includes("007 First Light"));
    assert.ok(msg0.includes("#285"));

    assert.equal(
      formatPlatinumMessage(15, "007 First Light", 285),
      formatPlatinumMessage(0, "007 First Light", 285)
    );
    assert.equal(
      formatPlatinumMessage(-1, "Elden Ring", 100),
      formatPlatinumMessage(14, "Elden Ring", 100)
    );

    const noNum = formatPlatinumMessage(1, "Hades");
    assert.ok(noNum.includes("Hades"));
    assert.equal(noNum.includes("{num}"), false);
    assert.equal(noNum.includes("#{num}"), false);
  });
});

describe("helpers puros (duração, termômetro e touch grass)", () => {
  it("formata durações em PT-BR corretamente", () => {
    assert.equal(formatDurationPt(0), "0m");
    assert.equal(formatDurationPt(-50), "0m");
    assert.equal(formatDurationPt(2700), "45m");
    assert.equal(formatDurationPt(7200), "2h 00m");
    assert.equal(formatDurationPt(14100), "3h 55m");
  });

  it("formata velocidade de platina em PT-BR corretamente", () => {
    assert.equal(formatPlatinumSpeedPt(45), "45s");
    assert.equal(formatPlatinumSpeedPt(789), "13m 09s");
    assert.equal(formatPlatinumSpeedPt(3281), "54m 41s");
    assert.equal(formatPlatinumSpeedPt(4530), "1h 15m");
    assert.equal(formatPlatinumSpeedPt(7953), "2h 12m");
    assert.equal(formatPlatinumSpeedPt(90000), "1d 1h");
  });

  it("formata total de horas de gameplay em PT-BR sem converter para dias", () => {
    assert.equal(formatPlaytimePt(null), "Indisponível");
    assert.equal(formatPlaytimePt(undefined), "Indisponível");
    assert.equal(formatPlaytimePt(0), "0m");
    assert.equal(formatPlaytimePt(43), "43s");
    assert.equal(formatPlaytimePt(123), "2m 03s");
    assert.equal(formatPlaytimePt(69329), "19h 15m");
    assert.equal(formatPlaytimePt(141273), "39h 14m");
  });

  it("formata o motivo do auto-pop com segundos por extenso e minutos quando >= 60s", () => {
    assert.equal(formatAutopopReasonPt(undefined), null);
    assert.equal(
      formatAutopopReasonPt("51 troféus em 2s", 51, 2),
      "51 troféus em 2 segundos"
    );
    assert.equal(
      formatAutopopReasonPt("33 troféus em 1s", 33, 1),
      "33 troféus em 1 segundo"
    );
    assert.equal(
      formatAutopopReasonPt("stack posterior em 241s", 52, 241),
      "52 troféus em 4m 01s"
    );
    assert.equal(
      formatAutopopReasonPt("2 rajadas de 1s (30+30 troféus)", 51, 155038),
      "2 rajadas de 1 segundo (30+30 troféus)"
    );
    assert.equal(
      formatAutopopTileSpeedPt(155038, "2 rajadas de 1s (30+30 troféus)"),
      "2×1s"
    );
    assert.equal(formatAutopopTileSpeedPt(130463, "43 troféus em 2s"), "2s");
    assert.equal(
      formatAutopopTileSpeedPt(445401, "Loja in-game (~20 troféus)"),
      "Loja"
    );
    assert.equal(
      formatAutopopTileSpeedPt(648306, "Save scum (2 finais em 15m 27s)"),
      "Save"
    );
    assert.equal(
      formatAutopopReasonPt("Save scum (2 finais em 15m 27s)", 34, 648306),
      "Save scum (2 finais em 15m 27s)"
    );
    assert.equal(formatAutopopTileSpeedPt(2, "51 troféus em 2s"), "2s");
  });

  it("calcula Termômetro do Sofá em todos os tiers", () => {
    const zero = computeChairThermometer(0);
    assert.equal(zero.pct, 18);
    assert.equal(zero.tier, "cold");
    assert.equal(zero.headline, "18% Frio");
    assert.equal(zero.status, "Frio / Em repouso");

    const warm = computeChairThermometer(3 * 3600); // 22 + 31.2 = 53
    assert.equal(warm.pct, 53);
    assert.equal(warm.tier, "warm");
    assert.equal(warm.headline, "53% Aquecido");
    assert.equal(warm.status, "Morno · Espuma confortável");

    const hot = computeChairThermometer(5 * 3600); // 22 + 52 = 74
    assert.equal(hot.pct, 74);
    assert.equal(hot.tier, "hot");
    assert.equal(hot.headline, "74% Aquecido");

    const critical = computeChairThermometer(7 * 3600); // 22 + 72.8 = 95
    assert.equal(critical.pct, 95);
    assert.equal(critical.tier, "critical");
    assert.equal(critical.headline, "95% Aquecido");

    const capped = computeChairThermometer(12 * 3600);
    assert.equal(capped.pct, 100);
    assert.equal(capped.tier, "critical");
  });

  it("calcula Touch Grass Meter em todos os tiers e limites", () => {
    const fresh = computeTouchGrass(2 * 3600);
    assert.equal(fresh.badge, "Vitamina D: OK");
    assert.ok(fresh.pct > 59);
    assert.equal(fresh.weekDurationFormatted, "2h 00m");

    const alert = computeTouchGrass(20 * 3600); // 100 - 54.28 = 46
    assert.equal(alert.pct, 46);
    assert.equal(alert.badge, "Alerta Solar");

    const vampire = computeTouchGrass(30 * 3600); // 100 - 81.4 = 19
    assert.equal(vampire.pct, 19);
    assert.equal(vampire.badge, "Modo Vampiro");

    const floor = computeTouchGrass(60 * 3600);
    assert.equal(floor.pct, 5);
  });
});

describe("buildDashboardDataFromSnapshots", () => {
  it("aplica regras de mood (chill, grind, marathon, plat), Math.ceil, fallback de imageUrl e semanas Seg->Dom", () => {
    const baseTrophies = (platEarned: number): PlayerDailySnapshot["trophies"] => ({
      summary: {
        trophyLevel: 571,
        progress: 42,
        tier: 6,
        earnedTrophies: {
          bronze: 9893,
          silver: 2956,
          gold: 1003,
          platinum: 284 + platEarned,
        },
        totalEarned: 14136 + platEarned,
      },
      totalTitles: 1,
      titles: [
        {
          npCommunicationId: "NPWR001_00",
          npServiceName: "trophy2",
          name: "Gran Turismo 7",
          platform: "PS5",
          // sem iconUrl propositalmente para testar fallback normalizado contra "Gran Turismo® 7"
          progress: platEarned > 0 ? 100 : 90,
          definedTrophies: { bronze: 30, silver: 10, gold: 4, platinum: 1 },
          earnedTrophies: {
            bronze: 30,
            silver: 10,
            gold: 4,
            platinum: platEarned,
          },
          lastUpdatedDateTime: "2026-12-20T02:00:00Z",
        },
      ],
    });

    const snapshots: PlayerDailySnapshot[] = [
      // Baseline (Seg 2026-12-14)
      makeSnapshot(
        "2026-12-14",
        [
          {
            titleId: "PPSA01547_00",
            name: "Grand Theft Auto VI",
            imageUrl: "https://image.api.playstation.com/gta6.png",
            seconds: 636480, // 176.8h
            sessions: 50,
          },
          {
            titleId: "PPSA01317_00",
            name: "Gran Turismo® 7",
            imageUrl: "https://image.api.playstation.com/gt7.png",
            seconds: 418680, // 116.3h
            sessions: 40,
          },
        ],
        baseTrophies(0)
      ),
      // Ter 2026-12-15: 3h exatas (10800s) -> chill (<= 3h), roundedHours = 3
      makeSnapshot(
        "2026-12-15",
        [
          {
            titleId: "PPSA01547_00",
            name: "Grand Theft Auto VI",
            imageUrl: "https://image.api.playstation.com/gta6.png",
            seconds: 636480 + 10800,
            sessions: 51,
          },
          {
            titleId: "PPSA01317_00",
            name: "Gran Turismo® 7",
            imageUrl: "https://image.api.playstation.com/gt7.png",
            seconds: 418680,
            sessions: 40,
          },
        ],
        baseTrophies(0)
      ),
      // Qua 2026-12-16: 4h 10m (15000s) -> grind (3 < h <= 5), roundedHours = 5
      makeSnapshot(
        "2026-12-16",
        [
          {
            titleId: "PPSA01547_00",
            name: "Grand Theft Auto VI",
            imageUrl: "https://image.api.playstation.com/gta6.png",
            seconds: 636480 + 10800 + 15000,
            sessions: 53,
          },
          {
            titleId: "PPSA01317_00",
            name: "Gran Turismo® 7",
            imageUrl: "https://image.api.playstation.com/gt7.png",
            seconds: 418680,
            sessions: 40,
          },
        ],
        baseTrophies(0)
      ),
      // Qui 2026-12-17: 5h 01m (18060s) -> marathon (> 5h), roundedHours = 6 (Personal Record)
      makeSnapshot(
        "2026-12-17",
        [
          {
            titleId: "PPSA01547_00",
            name: "Grand Theft Auto VI",
            imageUrl: "https://image.api.playstation.com/gta6.png",
            seconds: 636480 + 10800 + 15000 + 18060,
            sessions: 55,
          },
          {
            titleId: "PPSA01317_00",
            name: "Gran Turismo® 7",
            imageUrl: "https://image.api.playstation.com/gt7.png",
            seconds: 418680,
            sessions: 40,
          },
        ],
        baseTrophies(0)
      ),
      // Sex 2026-12-18: 1h 30m (5400s) + 1 platina -> plat sobrescreve horas!
      makeSnapshot(
        "2026-12-18",
        [
          {
            titleId: "PPSA01547_00",
            name: "Grand Theft Auto VI",
            imageUrl: "https://image.api.playstation.com/gta6.png",
            seconds: 636480 + 10800 + 15000 + 18060,
            sessions: 55,
          },
          {
            titleId: "PPSA01317_00",
            name: "Gran Turismo® 7",
            imageUrl: "https://image.api.playstation.com/gt7.png",
            seconds: 418680 + 5400,
            sessions: 41,
          },
        ],
        baseTrophies(1)
      ),
    ];

    const data = buildDashboardDataFromSnapshots(snapshots);

    assert.equal(data.isBaselineOnly, false);
    assert.equal(data.isPreviewMode, false);
    assert.equal(data.allTrackedDaysDesc.length, 4);

    const byDate = new Map(data.allTrackedDaysDesc.map((d) => [d.date, d]));

    // Os snapshots são coletados na manhã seguinte, então cada diff é transladado 1 dia para trás
    // chill (snapshot 2026-12-15 -> atividade de Seg 2026-12-14, 3h exatas)
    assert.equal(byDate.get("2026-12-14")?.mood, "chill");
    assert.equal(byDate.get("2026-12-14")?.moodLabel, "Jogatina Tranquila");
    assert.equal(byDate.get("2026-12-14")?.roundedHours, 3);

    // grind (snapshot 2026-12-16 -> atividade de Ter 2026-12-15, 4h 10m -> ceil 5)
    assert.equal(byDate.get("2026-12-15")?.mood, "grind");
    assert.equal(byDate.get("2026-12-15")?.moodLabel, "Grind");
    assert.equal(byDate.get("2026-12-15")?.roundedHours, 5);

    // marathon (snapshot 2026-12-17 -> atividade de Qua 2026-12-16, 5h 01m -> ceil 6)
    assert.equal(byDate.get("2026-12-16")?.mood, "marathon");
    assert.equal(byDate.get("2026-12-16")?.moodLabel, "Maratona");
    assert.equal(byDate.get("2026-12-16")?.roundedHours, 6);

    // plat (snapshot 2026-12-18 -> atividade de Qui 2026-12-17, 1h 30m -> ceil 2, com platina sobrescrevendo)
    const platDay = byDate.get("2026-12-17");
    assert.ok(platDay);
    assert.equal(platDay.mood, "plat");
    assert.equal(platDay.moodLabel, "Parabéns pela platina");
    assert.equal(platDay.roundedHours, 2);
    assert.equal(platDay.hasPlatinum, true);
    assert.equal(
      platDay.platinumGames[0]?.imageUrl,
      "https://image.api.playstation.com/gt7.png"
    );

    // Hero reflete o último dia (plat)
    assert.equal(data.hero.mood, "plat");
    assert.equal(data.hero.date, "2026-12-17");
    assert.equal(data.hero.headline, "Ontem Jotinha jogou 2 h");
    assert.equal(data.hero.platinumGain?.platinumNumber, 285);
    assert.equal(
      data.hero.platinumGain?.imageUrl,
      "https://image.api.playstation.com/gt7.png"
    );

    // Personal Record é o dia de 5h 01m (atividade de 2026-12-16, capturada em 2026-12-17)
    assert.ok(data.personalRecord);
    assert.equal(data.personalRecord.date, "2026-12-16");
    assert.equal(data.personalRecord.dayOfWeekShort, "Qua");
    assert.equal(data.personalRecord.roundedHours, 6);
    assert.equal(data.personalRecord.durationFormatted, "5h 01m");

    // Semanas Seg -> Dom com 7 posições (snapshot de Ter 15/12 ocupa Seg 14/12)
    assert.equal(data.weeks.length, 1);
    const week = data.weeks[0];
    assert.equal(week.days.length, 7);
    assert.equal(week.days[0].dayOfWeekShort, "Seg");
    assert.equal(week.days[0].date, "2026-12-14");
    assert.equal(week.days[0].isTracked, true);
    assert.equal(week.days[1].isTracked, true);
    assert.equal(week.days[3].date, "2026-12-17");
    assert.equal(week.days[3].isTracked, true);
    assert.equal(week.days[4].isTracked, false);
    assert.equal(week.days[6].dayOfWeekShort, "Dom");
    assert.equal(week.days[6].date, "2026-12-20");
    assert.equal(week.days[6].isTracked, false);

    // Vault Top 2 com formatação PT-BR
    assert.equal(data.vault.mostPlayedGames.length, 2);
    assert.equal(data.vault.mostPlayedGames[0].name, "Grand Theft Auto VI");
    assert.ok(data.vault.mostPlayedGames[0].hoursFormatted.includes(","));
    assert.ok(data.vault.mostPlayedGames[0].hoursFormatted.endsWith("h"));
  });

  it("suporta 1 único snapshot (isBaselineOnly: true) sem lançar erro", () => {
    const single = makeSnapshot("2026-12-16", [
      {
        titleId: "PPSA01547_00",
        name: "Grand Theft Auto VI",
        seconds: 36000,
        sessions: 5,
      },
    ]);

    const data = buildDashboardDataFromSnapshots([single]);
    assert.equal(data.isBaselineOnly, true);
    assert.equal(data.allTrackedDaysDesc.length, 0);
    assert.equal(data.personalRecord, null);
    assert.equal(data.weeks.length, 1);
    assert.equal(data.weeks[0].days.length, 7);
    assert.equal(data.hero.headline, "Ontem Jotinha jogou 0 h");
  });

  it("suporta previewMood para todos os 4 estados", () => {
    const snap1 = makeSnapshot("2026-12-19", [
      {
        titleId: "PPSA01547_00",
        name: "Grand Theft Auto VI",
        imageUrl: "https://image.api.playstation.com/gta6.png",
        seconds: 10000,
        sessions: 3,
      },
    ]);
    const snap2 = makeSnapshot("2026-12-20", [
      {
        titleId: "PPSA01547_00",
        name: "Grand Theft Auto VI",
        imageUrl: "https://image.api.playstation.com/gta6.png",
        seconds: 13600,
        sessions: 4,
      },
    ]);

    const expectations: Record<MoodKey, string> = {
      chill: "Jogatina Tranquila",
      grind: "Grind",
      marathon: "Maratona",
      plat: "Parabéns pela platina",
    };

    for (const [mood, expectedLabel] of Object.entries(expectations) as Array<
      [MoodKey, string]
    >) {
      const data = buildDashboardDataFromSnapshots([snap1, snap2], {
        previewMood: mood,
      });
      assert.equal(data.isPreviewMode, true);
      assert.equal(data.hero.mood, mood);
      assert.equal(data.hero.moodLabel, expectedLabel);
      assert.equal(data.hero.bannerSlot, mood);
      assert.equal(data.hero.bannerUrl, `/api/banner/${mood}`);
      assert.match(data.hero.headline, /^Ontem Jotinha jogou \d+ h$/);
      if (mood === "plat") {
        assert.ok(data.hero.platinumGain);
      } else {
        assert.equal(data.hero.platinumGain, undefined);
      }
    }
  });

  it("posiciona o snapshot coletado na segunda-feira no domingo da semana anterior", () => {
    const sundaySnap = makeSnapshot("2026-12-20", [
      {
        titleId: "PPSA01547_00",
        name: "Grand Theft Auto VI",
        seconds: 10000,
        sessions: 3,
      },
    ]);
    const mondaySnap = makeSnapshot("2026-12-21", [
      {
        titleId: "PPSA01547_00",
        name: "Grand Theft Auto VI",
        seconds: 17200,
        sessions: 5,
      },
    ]);

    const data = buildDashboardDataFromSnapshots([sundaySnap, mondaySnap]);
    assert.equal(data.weeks.length, 1);
    const week = data.weeks[0];
    assert.equal(week.weekStart, "2026-12-14");
    assert.equal(week.weekEnd, "2026-12-20");
    assert.equal(week.days[6].dayOfWeekShort, "Dom");
    assert.equal(week.days[6].date, "2026-12-20");
    assert.equal(week.days[6].isTracked, true);
    assert.equal(week.days[6].totalDeltaSeconds, 7200);
    assert.equal(week.days[6].roundedHours, 2);
    assert.equal(data.hero.date, "2026-12-20");
    // Data de publicação no preview continua refletindo a captura (Seg 21/12 04:17 BRT)
    assert.equal(
      data.rssPreviewItems[0]?.pubDateFormatted,
      "Seg, 21 Dez 2026 · 04:17 BRT"
    );
  });

  it("filtra auto-pops e registros não confiáveis e monta top 5 platinas mais rápidas com arte", () => {
    const snap = makeSnapshot("2026-12-20", [
      {
        titleId: "CUSA00001_00",
        name: "Jak II",
        imageUrl: "https://image.api.playstation.com/jak2.png",
        seconds: 952,
        sessions: 1,
      },
      {
        titleId: "CUSA00002_00",
        name: "Jack N' Jill DX",
        imageUrl: "https://image.api.playstation.com/jnj.png",
        seconds: 970,
        sessions: 1,
      },
    ]);

    const makeRec = (
      id: string,
      name: string,
      durationSeconds: number,
      opts?: { isLikelyAutopop?: boolean; isReliable?: boolean }
    ) => ({
      npCommunicationId: id,
      npServiceName: "trophy" as const,
      name,
      platform: "PS4",
      trophyGroupId: "default" as const,
      totalGroupTrophies: 30,
      earnedGroupTrophies: 30,
      missingTimestampCount: opts?.isReliable === false ? 2 : 0,
      firstTrophyEarnedAt: "2020-01-01T12:00:00Z",
      platinumEarnedAt: "2020-01-01T13:00:00Z",
      lastTrophyEarnedAt: "2020-01-01T13:00:00Z",
      durationSeconds,
      spanToLastTrophySeconds: durationSeconds,
      isReliable: opts?.isReliable ?? true,
      isLikelyAutopop: opts?.isLikelyAutopop ?? false,
      fetchedAt: "2026-12-20T22:00:00Z",
    });

    const platinumCache: PlatinumCacheFile = {
      schemaVersion: 1,
      onlineId: "J-Gates1",
      accountId: "6705643528023865900",
      trophyGroupId: "default",
      updatedAt: "2026-12-20T22:00:00Z",
      platinums: {
        AUTOPOP: makeRec("AUTOPOP", "RE2 Autopop", 1, { isLikelyAutopop: true }),
        UNRELIABLE: makeRec("UNRELIABLE", "Old PS3", 10, { isReliable: false }),
        P6: makeRec("P6", "Jogo 6", 9000),
        P2: makeRec("P2", "Jack N' Jill DX", 927),
        P4: makeRec("P4", "Conan Exiles", 4530),
        P1: makeRec("P1", "Jak II", 789),
        P5: makeRec("P5", "Jak 3", 7953),
        P3: makeRec("P3", "Midnight Deluxe", 3281),
      },
    };

    const data = buildDashboardDataFromSnapshots([snap], { platinumCache });
    assert.equal(data.fastestPlatinums.length, 5);
    assert.deepEqual(
      data.fastestPlatinums.map((p) => p.name),
      ["Jak II", "Jack N' Jill DX", "Midnight Deluxe", "Conan Exiles", "Jak 3"]
    );
    assert.equal(data.fastestPlatinums[0].rank, 1);
    assert.equal(data.fastestPlatinums[0].durationFormatted, "13m 09s");
    assert.equal(
      data.fastestPlatinums[0].imageUrl,
      "https://image.api.playstation.com/jak2.png"
    );
    assert.equal(data.fastestPlatinums[1].durationFormatted, "15m 27s");
  });

  it("extrai platinas com auto-pop ordenadas por data e resolve capa e horas de gameplay", () => {
    const snap = makeSnapshot("2026-12-20", [
      {
        titleId: "CUSA02299_00",
        name: "Marvel's Spider-Man",
        category: "ps4_game",
        imageUrl: "https://image.api.playstation.com/spidey-ps4.png",
        seconds: 33678,
        sessions: 12,
      },
      {
        titleId: "PPSA01467_00",
        name: "Marvel's Spider-Man",
        category: "ps5_native_game",
        imageUrl: "https://image.api.playstation.com/spidey-ps5.png",
        seconds: 123,
        sessions: 1,
      },
      {
        titleId: "PPSA03952_00",
        name: "RESIDENT EVIL 3",
        category: "ps5_native_game",
        imageUrl: "https://image.api.playstation.com/re3-ps5.png",
        seconds: 43,
        sessions: 1,
      },
    ]);

    const platinumCache: PlatinumCacheFile = {
      schemaVersion: 1,
      onlineId: "J-Gates1",
      accountId: "6705643528023865900",
      trophyGroupId: "default",
      updatedAt: "2026-12-20T22:00:00Z",
      platinums: {
        RE3: {
          npCommunicationId: "NPWR24748_00",
          npServiceName: "trophy2",
          name: "RESIDENT EVIL 3",
          platform: "PS5",
          trophyGroupId: "default",
          totalGroupTrophies: 33,
          earnedGroupTrophies: 33,
          missingTimestampCount: 0,
          firstTrophyEarnedAt: "2022-06-14T01:39:36Z",
          platinumEarnedAt: "2022-06-14T01:39:37Z",
          lastTrophyEarnedAt: "2022-06-14T01:39:37Z",
          durationSeconds: 1,
          spanToLastTrophySeconds: 1,
          isReliable: true,
          isLikelyAutopop: true,
          autopopReason: "33 troféus em 1s",
          matchedPlayDurationSeconds: 43,
          fetchedAt: "2026-12-20T22:00:00Z",
        },
        SPIDEY: {
          npCommunicationId: "NPWR20813_00",
          npServiceName: "trophy2",
          name: "Marvel's Spider-Man Remastered",
          platform: "PS5",
          trophyGroupId: "default",
          totalGroupTrophies: 51,
          earnedGroupTrophies: 51,
          missingTimestampCount: 0,
          firstTrophyEarnedAt: "2025-09-17T01:55:56Z",
          platinumEarnedAt: "2025-09-17T01:55:58Z",
          lastTrophyEarnedAt: "2025-09-17T01:55:58Z",
          durationSeconds: 2,
          spanToLastTrophySeconds: 2,
          isReliable: true,
          isLikelyAutopop: true,
          autopopReason: "51 troféus em 2s",
          fetchedAt: "2026-12-20T22:00:00Z",
        },
        LEGIT: {
          npCommunicationId: "NPWR99999_00",
          npServiceName: "trophy2",
          name: "Elden Ring",
          platform: "PS5",
          trophyGroupId: "default",
          totalGroupTrophies: 42,
          earnedGroupTrophies: 42,
          missingTimestampCount: 0,
          firstTrophyEarnedAt: "2024-01-01T12:00:00Z",
          platinumEarnedAt: "2024-02-01T12:00:00Z",
          lastTrophyEarnedAt: "2024-02-01T12:00:00Z",
          durationSeconds: 2678400,
          spanToLastTrophySeconds: 2678400,
          isReliable: true,
          isLikelyAutopop: false,
          fetchedAt: "2026-12-20T22:00:00Z",
        },
      },
    };

    const data = buildDashboardDataFromSnapshots([snap], { platinumCache });
    assert.equal(data.autopopPlatinums.length, 2);
    // Ordenado do mais recente para o mais antigo
    assert.equal(data.autopopPlatinums[0].name, "Marvel's Spider-Man Remastered");
    assert.equal(data.autopopPlatinums[0].autopopDateFormatted, "16/09/2025");
    assert.equal(data.autopopPlatinums[0].playDurationSeconds, 123);
    assert.equal(data.autopopPlatinums[0].playDurationFormatted, "2m 03s");
    assert.equal(
      data.autopopPlatinums[0].imageUrl,
      "https://image.api.playstation.com/spidey-ps5.png"
    );

    assert.equal(data.autopopPlatinums[1].name, "RESIDENT EVIL 3");
    assert.equal(data.autopopPlatinums[1].autopopDateFormatted, "13/06/2022");
    assert.equal(data.autopopPlatinums[1].playDurationSeconds, 43);
    assert.equal(data.autopopPlatinums[1].playDurationFormatted, "43s");
    assert.equal(
      data.autopopPlatinums[1].imageUrl,
      "https://image.api.playstation.com/re3-ps5.png"
    );
  });

  it("carrega dados reais do diretório data/snapshots via loadDashboardData", async () => {
    const data = await loadDashboardData();
    assert.equal(data.onlineId, "J-Gates1");
    assert.equal(data.isBaselineOnly, false);
    assert.ok(data.allTrackedDaysDesc.length >= 1);
    assert.ok(data.vault.mostPlayedGames.length >= 1);
    assert.match(data.hero.headline, /^Ontem Jotinha jogou \d+ h$/);
    assert.equal(data.fastestPlatinums.length, 5);
    assert.equal(data.fastestPlatinums[0].name, "Jak II");
    assert.equal(data.fastestPlatinums[0].durationFormatted, "13m 09s");
    for (const plat of data.fastestPlatinums) {
      assert.ok(plat.imageUrl, `Esperava imageUrl para ${plat.name}`);
    }
    assert.equal(data.autopopPlatinums.length, 12);
    const bloodborne = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR05818_00"
    );
    assert.ok(bloodborne, "Esperava Bloodborne no mural do auto pop");
    assert.equal(bloodborne.autopopDateFormatted, "08/05/2015");
    assert.ok(bloodborne.autopopNote?.includes("15m 27s"));
    const gtav = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR21647_00"
    );
    assert.ok(gtav, "Esperava Grand Theft Auto V (PS5) no mural do auto pop");
    assert.equal(gtav.playDurationSeconds, 1743);
    assert.equal(gtav.playDurationFormatted, "29m 03s");
    assert.ok(gtav.autopopNote?.includes("PS4"));

    const nioh2 = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR21360_00"
    );
    assert.ok(nioh2, "Esperava Nioh 2 (PS5) no mural do auto pop");
    assert.equal(
      formatAutopopReasonPt(
        nioh2.autopopReason,
        nioh2.earnedTrophiesCount,
        nioh2.durationSeconds
      ),
      "43 troféus em 2 segundos"
    );

    const re7 = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR26708_00"
    );
    assert.ok(re7, "Esperava Resident Evil 7 (PS5) no mural do auto pop");
    assert.equal(
      formatAutopopReasonPt(
        re7.autopopReason,
        re7.earnedTrophiesCount,
        re7.durationSeconds
      ),
      "29 troféus em 33 segundos"
    );

    const dsdc = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR21859_00"
    );
    assert.ok(dsdc, "Esperava Death Stranding Director's Cut (PS5) no mural");
    assert.equal(dsdc.autopopDateFormatted, "07/01/2025");
    assert.equal(dsdc.platinumEarnedAt, null);

    const nier = data.autopopPlatinums.find(
      (ap) => ap.npCommunicationId === "NPWR08983_00"
    );
    assert.ok(nier, "Esperava NieR:Automata no mural do auto pop");
    assert.ok(nier.autopopNote?.includes("Transcendent Being"));
    for (const ap of data.autopopPlatinums) {
      assert.ok(ap.imageUrl, `Esperava imageUrl para auto-pop ${ap.name}`);
      assert.ok(
        ap.autopopDateFormatted,
        `Esperava data formatada para auto-pop ${ap.name}`
      );
      assert.ok(
        typeof ap.playDurationSeconds === "number" && ap.playDurationSeconds > 0,
        `Esperava playDurationSeconds > 0 para auto-pop ${ap.name}`
      );
    }
  });
});

describe("lifeCounter e cemetery", () => {
  it("soma as horas de vida e só sepulta quem está sem atividade há mais de 30 dias", () => {
    const trophies: PlayerDailySnapshot["trophies"] = {
      summary: {
        trophyLevel: 571,
        progress: 5,
        tier: 6,
        earnedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
        totalEarned: 18,
      },
      totalTitles: 4,
      titles: [
        {
          npCommunicationId: "NPWR00001_00",
          npServiceName: "trophy2",
          name: "Dropado Antigo",
          platform: "PS5",
          progress: 40,
          definedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
          earnedTrophies: { bronze: 6, silver: 1, gold: 0, platinum: 0 },
          lastUpdatedDateTime: "2026-01-10T12:00:00Z",
        },
        {
          npCommunicationId: "NPWR00002_00",
          npServiceName: "trophy2",
          name: "Jogou Sem Troféu",
          platform: "PS5",
          progress: 82,
          definedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
          earnedTrophies: { bronze: 9, silver: 4, gold: 1, platinum: 0 },
          lastUpdatedDateTime: "2026-10-01T12:00:00Z",
        },
        {
          npCommunicationId: "NPWR00003_00",
          npServiceName: "trophy2",
          name: "Ativo Recente",
          platform: "PS5",
          progress: 84,
          definedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
          earnedTrophies: { bronze: 9, silver: 5, gold: 1, platinum: 0 },
          lastUpdatedDateTime: "2026-12-20T12:00:00Z",
        },
        {
          npCommunicationId: "NPWR00004_00",
          npServiceName: "trophy2",
          name: "Completo Antigo",
          platform: "PS4",
          progress: 100,
          definedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
          earnedTrophies: { bronze: 10, silver: 5, gold: 2, platinum: 1 },
          lastUpdatedDateTime: "2020-01-01T12:00:00Z",
        },
      ],
    };

    const day1 = makeSnapshot(
      "2026-12-20",
      [
        { titleId: "PPSA00001_00", name: "Jogou Sem Troféu", seconds: 3600, sessions: 2 },
        { titleId: "PPSA00002_00", name: "Outro Jogo", seconds: 7200, sessions: 3 },
      ],
      trophies
    );
    const day2 = makeSnapshot(
      "2026-12-21",
      [
        { titleId: "PPSA00001_00", name: "Jogou Sem Troféu", seconds: 7200, sessions: 4 },
        { titleId: "PPSA00002_00", name: "Outro Jogo", seconds: 7200, sessions: 3 },
      ],
      trophies
    );
    // Última sessão dentro dos 30 dias, mesmo sem troféu novo.
    day2.games[0].lastPlayedDateTime = "2026-11-28T11:34:39Z";
    day2.games[1].lastPlayedDateTime = "2026-06-01T00:00:00Z";

    const data = buildDashboardDataFromSnapshots([day1, day2]);

    assert.equal(data.lifeCounter.totalSeconds, 14400);
    assert.equal(data.lifeCounter.totalHoursFormatted, "4 h");
    assert.equal(data.lifeCounter.yesterdaySeconds, 3600);

    assert.equal(data.cemetery.totalIncomplete, 3);
    assert.equal(data.cemetery.activeIncomplete, 2);
    assert.equal(data.cemetery.totalDropped, 1);
    assert.equal(data.cemetery.games[0].name, "Dropado Antigo");
    assert.equal(data.cemetery.games[0].missingTrophies, 11);
    assert.ok(data.cemetery.games[0].abandonedDays > 30);
  });
});
