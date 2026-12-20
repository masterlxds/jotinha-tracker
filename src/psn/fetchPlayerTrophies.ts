import {
  getUserTitles,
  getUserTrophyProfileSummary,
  type AuthorizationPayload,
} from "psn-api";
import type {
  PlayerTrophiesSnapshot,
  TrophyCounts,
  TrophyTitleSnapshot,
} from "../storage/types.js";

function sumTrophies(counts: TrophyCounts): number {
  return counts.bronze + counts.silver + counts.gold + counts.platinum;
}

export async function fetchPlayerTrophies(
  authorization: AuthorizationPayload,
  accountId: string
): Promise<PlayerTrophiesSnapshot> {
  const summaryResponse = await getUserTrophyProfileSummary(authorization, accountId);

  const earnedSummary: TrophyCounts = {
    bronze: summaryResponse.earnedTrophies.bronze,
    silver: summaryResponse.earnedTrophies.silver,
    gold: summaryResponse.earnedTrophies.gold,
    platinum: summaryResponse.earnedTrophies.platinum,
  };

  const limit = 800;
  let offset = 0;
  const titles: TrophyTitleSnapshot[] = [];

  while (true) {
    const response = await getUserTitles(authorization, accountId, {
      limit,
      offset,
    });

    const batch = response.trophyTitles ?? [];
    for (const item of batch) {
      titles.push({
        npCommunicationId: item.npCommunicationId,
        npServiceName: item.npServiceName,
        name: item.trophyTitleName,
        platform: String(item.trophyTitlePlatform),
        iconUrl: item.trophyTitleIconUrl || undefined,
        progress: item.progress,
        definedTrophies: {
          bronze: item.definedTrophies.bronze,
          silver: item.definedTrophies.silver,
          gold: item.definedTrophies.gold,
          platinum: item.definedTrophies.platinum,
        },
        earnedTrophies: {
          bronze: item.earnedTrophies.bronze,
          silver: item.earnedTrophies.silver,
          gold: item.earnedTrophies.gold,
          platinum: item.earnedTrophies.platinum,
        },
        lastUpdatedDateTime: item.lastUpdatedDateTime,
      });
    }

    const nextOffset = response.nextOffset;
    if (
      typeof nextOffset !== "number" ||
      nextOffset <= offset ||
      batch.length === 0 ||
      titles.length >= response.totalItemCount
    ) {
      break;
    }

    offset = nextOffset;
  }

  // Ordenação determinística para manter diffs do Git limpos
  titles.sort((a, b) => a.npCommunicationId.localeCompare(b.npCommunicationId));

  return {
    summary: {
      trophyLevel: Number.parseInt(summaryResponse.trophyLevel, 10) || 0,
      progress: summaryResponse.progress,
      tier: summaryResponse.tier,
      earnedTrophies: earnedSummary,
      totalEarned: sumTrophies(earnedSummary),
    },
    totalTitles: titles.length,
    titles,
  };
}
