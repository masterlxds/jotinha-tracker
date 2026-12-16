import {
  getUserPlayedGames,
  makeUniversalSearch,
  type AuthorizationPayload,
} from "psn-api";
import { parseIsoDurationToSeconds } from "./duration.js";
import type { GameSnapshot } from "../storage/types.js";

export async function resolveAccountId(
  authorization: AuthorizationPayload,
  onlineId: string
): Promise<{ accountId: string; onlineId: string }> {
  const searchResponse = await makeUniversalSearch(
    authorization,
    onlineId,
    "SocialAllAccounts"
  );

  const results = searchResponse.domainResponses[0]?.results ?? [];
  const exactMatch = results.find(
    (item) =>
      item.socialMetadata?.onlineId?.toLowerCase() === onlineId.toLowerCase()
  );

  if (!exactMatch?.socialMetadata?.accountId) {
    throw new Error(
      `Não foi possível encontrar o PSN Online ID "${onlineId}". Verifique se o nome está correto.`
    );
  }

  return {
    accountId: exactMatch.socialMetadata.accountId,
    onlineId: exactMatch.socialMetadata.onlineId,
  };
}

export async function fetchAllPlayedGames(
  authorization: AuthorizationPayload,
  accountId: string
): Promise<GameSnapshot[]> {
  const limit = 200;
  let offset = 0;
  const collected: GameSnapshot[] = [];

  while (true) {
    const response = await getUserPlayedGames(authorization, accountId, {
      limit,
      offset,
    });

    const titles = response.titles ?? [];
    for (const title of titles) {
      collected.push({
        titleId: title.titleId,
        name: title.localizedName || title.name,
        category: title.category || "unknown",
        imageUrl: title.localizedImageUrl || title.imageUrl || undefined,
        playDurationIso: title.playDuration || "PT0S",
        playDurationSeconds: parseIsoDurationToSeconds(title.playDuration),
        playCount: typeof title.playCount === "number" ? title.playCount : 0,
        firstPlayedDateTime: title.firstPlayedDateTime || null,
        lastPlayedDateTime: title.lastPlayedDateTime || null,
      });
    }

    const nextOffset = response.nextOffset;
    if (
      typeof nextOffset !== "number" ||
      nextOffset <= offset ||
      titles.length === 0 ||
      collected.length >= response.totalItemCount
    ) {
      break;
    }

    offset = nextOffset;
  }

  // Ordena de forma determinística para manter diffs do Git limpos
  collected.sort((a, b) => a.titleId.localeCompare(b.titleId));
  return collected;
}
