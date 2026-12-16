import { authenticatePsn } from "../psn/auth.js";
import { fetchAllPlayedGames, resolveAccountId } from "../psn/fetchPlayerTitles.js";
import { fetchPlayerTrophies } from "../psn/fetchPlayerTrophies.js";
import { FileSnapshotStore } from "../storage/fileStore.js";
import type { PlayerDailySnapshot } from "../storage/types.js";

function formatDateInTimezone(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date); // YYYY-MM-DD
}

async function main(): Promise<void> {
  const npsso = process.env.PSN_NPSSO;
  const requestedOnlineId = process.env.PSN_ONLINE_ID?.trim();
  const explicitAccountId = process.env.PSN_ACCOUNT_ID?.trim();
  const timeZone = process.env.SNAPSHOT_TIMEZONE?.trim() || "America/Sao_Paulo";
  const snapshotsDir = process.env.SNAPSHOTS_DIR?.trim();

  if (!npsso) {
    throw new Error("Variável de ambiente PSN_NPSSO é obrigatória.");
  }

  if (!requestedOnlineId) {
    throw new Error("Variável de ambiente PSN_ONLINE_ID é obrigatória.");
  }

  console.log(`[PSN Collector] Autenticando na PSN...`);
  const authorization = await authenticatePsn(npsso);

  let accountId = explicitAccountId;
  let canonicalOnlineId = requestedOnlineId;

  if (!accountId) {
    console.log(`[PSN Collector] Resolvendo accountId para "${requestedOnlineId}"...`);
    const resolved = await resolveAccountId(authorization, requestedOnlineId);
    accountId = resolved.accountId;
    canonicalOnlineId = resolved.onlineId;
  }

  console.log(
    `[PSN Collector] Buscando jogos jogados de "${canonicalOnlineId}" (accountId=${accountId})...`
  );
  const games = await fetchAllPlayedGames(authorization, accountId);

  console.log(`[PSN Collector] Buscando estado de troféus de "${canonicalOnlineId}"...`);
  const trophies = await fetchPlayerTrophies(authorization, accountId);

  const now = new Date();
  const snapshotDate = formatDateInTimezone(now, timeZone);

  const snapshot: PlayerDailySnapshot = {
    schemaVersion: 1,
    date: snapshotDate,
    capturedAt: now.toISOString(),
    onlineId: canonicalOnlineId,
    accountId,
    totalGames: games.length,
    games,
    trophies,
  };

  const store = new FileSnapshotStore(snapshotsDir);
  const savedPath = await store.saveSnapshot(snapshot);

  const { summary } = trophies;
  console.log(
    `[PSN Collector] Snapshot salvo em ${savedPath} ` +
      `(${games.length} jogos, ${trophies.totalTitles} listas de troféus, ` +
      `nível ${summary.trophyLevel}, ${summary.totalEarned} troféus totais para ${snapshotDate}).`
  );
}

main().catch((error) => {
  console.error("[PSN Collector] Erro fatal:", error instanceof Error ? error.message : error);
  process.exit(1);
});
