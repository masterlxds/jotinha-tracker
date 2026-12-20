import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveBannerAsset } from "../src/dashboard/bannerAssets.js";
import { buildDashboardDataFromSnapshots } from "../src/dashboard/buildDashboardData.js";
import { generateRssXml } from "../src/dashboard/generateRss.js";
import type { PlayerDailySnapshot } from "../src/storage/types.js";

function makeSnapshot(
  date: string,
  games: Array<{
    titleId: string;
    name: string;
    imageUrl?: string;
    seconds: number;
    sessions: number;
  }>,
  platinumCount = 0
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
      category: "ps5_native_game",
      imageUrl: g.imageUrl,
      playDurationIso: `PT${g.seconds}S`,
      playDurationSeconds: g.seconds,
      playCount: g.sessions,
      firstPlayedDateTime: "2026-01-01T00:00:00Z",
      lastPlayedDateTime: `${date}T02:00:00Z`,
    })),
    trophies: {
      summary: {
        trophyLevel: 571,
        progress: 50,
        tier: 6,
        earnedTrophies: {
          bronze: 100,
          silver: 50,
          gold: 20,
          platinum: 284 + platinumCount,
        },
        totalEarned: 454 + platinumCount,
      },
      totalTitles: 1,
      titles: [
        {
          npCommunicationId: "NPWR999_00",
          npServiceName: "trophy2",
          name: "Ratchet & Clank: <Rift> \"Apart\"",
          platform: "PS5",
          progress: platinumCount > 0 ? 100 : 80,
          definedTrophies: { bronze: 20, silver: 10, gold: 5, platinum: 1 },
          earnedTrophies: {
            bronze: 20,
            silver: 10,
            gold: 5,
            platinum: platinumCount,
          },
          lastUpdatedDateTime: `${date}T02:00:00Z`,
        },
      ],
    },
  };
}

describe("generateRssXml", () => {
  it("gera RSS 2.0 válido com atom:link, guid determinístico, enclosure real, content:encoded e XML escaping", async () => {
    const snap1 = makeSnapshot(
      "2026-12-19",
      [
        {
          titleId: "PPSA001",
          name: 'Ratchet & Clank: <Rift> "Apart"',
          imageUrl: "https://image.api.playstation.com/ratchet.png",
          seconds: 10000,
          sessions: 5,
        },
      ],
      0
    );
    const snap2 = makeSnapshot(
      "2026-12-20",
      [
        {
          titleId: "PPSA001",
          name: 'Ratchet & Clank: <Rift> "Apart"',
          imageUrl: "https://image.api.playstation.com/ratchet.png",
          seconds: 10000 + 7200,
          sessions: 7,
        },
      ],
      1
    );

    const data = buildDashboardDataFromSnapshots([snap1, snap2]);
    const xml = await generateRssXml(data, "https://jotinha-tracker.vercel.app/");
    const platAsset = await resolveBannerAsset("plat");

    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(
      xml.includes(
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">'
      )
    );
    assert.ok(
      xml.includes(
        '<atom:link href="https://jotinha-tracker.vercel.app/rss.xml" rel="self" type="application/rss+xml" />'
      )
    );
    assert.ok(
      xml.includes(
        '<guid isPermaLink="false">jotinha-tracker:J-Gates1:2026-12-19</guid>'
      )
    );
    assert.ok(
      xml.includes(
        `<enclosure url="https://jotinha-tracker.vercel.app/api/banner/plat" length="${
          platAsset?.sizeBytes ?? 0
        }" type="${platAsset?.mimeType ?? "image/jpeg"}" />`
      )
    );
    assert.ok(xml.includes("<content:encoded><![CDATA["));
    assert.ok(
      xml.includes("https://image.api.playstation.com/ratchet.png")
    );
    // XML escaping no título/descrição
    assert.ok(
      xml.includes("Ratchet &amp; Clank: &lt;Rift&gt; &quot;Apart&quot;")
    );
  });

  it("limita o feed a no máximo 60 itens mesmo com mais de 60 dias monitorados", async () => {
    const snapshots: PlayerDailySnapshot[] = [];
    const startMs = Date.UTC(2026, 0, 1, 12, 0, 0);
    for (let i = 0; i <= 65; i += 1) {
      const d = new Date(startMs + i * 86_400_000);
      const dateStr = d.toISOString().slice(0, 10);
      snapshots.push(
        makeSnapshot(dateStr, [
          {
            titleId: "PPSA001",
            name: "Grand Theft Auto VI",
            seconds: i * 3600,
            sessions: i,
          },
        ])
      );
    }

    const data = buildDashboardDataFromSnapshots(snapshots);
    assert.equal(data.allTrackedDaysDesc.length, 65);

    const xml = await generateRssXml(data, "https://jotinha-tracker.vercel.app");
    const itemMatches = xml.match(/<item>/g) ?? [];
    assert.equal(itemMatches.length, 60);
  });
});
