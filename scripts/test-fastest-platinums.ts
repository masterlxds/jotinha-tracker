import fs from "node:fs/promises";
import path from "node:path";
import type { AuthorizationPayload, UserThinTrophy, UserTrophiesEarnedForTitleResponse } from "psn-api";
import { authenticatePsn } from "../src/psn/auth.js";
import { FileSnapshotStore } from "../src/storage/fileStore.js";
import type { GameSnapshot, PlayerDailySnapshot, TrophyTitleSnapshot } from "../src/storage/types.js";

const TROPHY_BASE_URL = "https://m.np.playstation.com/api/trophy";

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

interface CliOptions {
  player?: string;
  cachePath?: string;
  npssoFile?: string;
  dryRun: boolean;
  sample: boolean;
  refresh: boolean;
  limit?: number;
  delayMs: number;
  group: "default" | "all";
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    dryRun: false,
    sample: false,
    refresh: false,
    delayMs: 1200,
    group: "default",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--sample") {
      opts.sample = true;
    } else if (arg === "--refresh") {
      opts.refresh = true;
    } else if (arg === "--player" && argv[i + 1]) {
      opts.player = argv[++i];
    } else if (arg === "--cache" && argv[i + 1]) {
      opts.cachePath = argv[++i];
    } else if (arg === "--npsso-file" && argv[i + 1]) {
      opts.npssoFile = argv[++i];
    } else if (arg === "--limit" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) opts.limit = parsed;
    } else if (arg === "--delay-ms" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed >= 0) opts.delayMs = parsed;
    } else if (arg === "--group" && argv[i + 1]) {
      const val = argv[++i];
      if (val === "default" || val === "all") opts.group = val;
    }
  }

  return opts;
}

function normalizeTitleName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[®™:–—-]/g, " ")
    .replace(/\btrophies\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDurationHuman(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "N/A";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${String(mins).padStart(2, "0")}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadLatestSnapshot(requestedPlayer?: string): Promise<PlayerDailySnapshot> {
  const store = new FileSnapshotStore();
  let player = requestedPlayer?.trim() || process.env.PSN_ONLINE_ID?.trim();
  if (!player) {
    const players = await store.listPlayers();
    player = players[0];
  }
  if (!player) {
    throw new Error("Nenhum jogador encontrado em data/snapshots.");
  }
  const snapshots = await store.listSnapshots(player);
  if (snapshots.length === 0) {
    throw new Error(`Nenhum snapshot encontrado para "${player}".`);
  }
  return snapshots[snapshots.length - 1];
}

async function readCache(filePath: string): Promise<PlatinumCacheFile | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as PlatinumCacheFile;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

async function writeCache(filePath: string, cache: PlatinumCacheFile): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  // Ordenação determinística das chaves
  const sortedPlats: Record<string, PlatinumTimingRecord> = {};
  for (const key of Object.keys(cache.platinums).sort((a, b) => a.localeCompare(b))) {
    sortedPlats[key] = cache.platinums[key];
  }
  const payload: PlatinumCacheFile = {
    ...cache,
    updatedAt: new Date().toISOString(),
    platinums: sortedPlats,
  };
  await fs.writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function buildGameLookup(games: GameSnapshot[]): Map<string, GameSnapshot[]> {
  const map = new Map<string, GameSnapshot[]>();
  for (const g of games) {
    const key = normalizeTitleName(g.name);
    const list = map.get(key) ?? [];
    list.push(g);
    map.set(key, list);
  }
  return map;
}

function findMatchedGame(
  title: TrophyTitleSnapshot,
  gameLookup: Map<string, GameSnapshot[]>
): GameSnapshot | undefined {
  const candidates = gameLookup.get(normalizeTitleName(title.name));
  if (!candidates || candidates.length === 0) return undefined;
  const platLower = title.platform.toLowerCase();
  return (
    candidates.find(
      (g) =>
        (platLower.includes("ps5") && g.category.includes("ps5")) ||
        (platLower.includes("ps4") && g.category.includes("ps4"))
    ) ?? candidates[0]
  );
}

interface FetchTrophiesResult {
  trophies: UserThinTrophy[];
  requestCount: number;
  lastStatus: number;
  rateLimitHeaders: Record<string, string>;
  elapsedMs: number;
}

async function fetchEarnedTrophiesWithRateLimit(
  authorization: AuthorizationPayload,
  accountId: string,
  title: TrophyTitleSnapshot,
  trophyGroupId: "default" | "all",
  maxRetries = 3
): Promise<FetchTrophiesResult> {
  const trophies: UserThinTrophy[] = [];
  let offset = 0;
  const limit = 500;
  let requestCount = 0;
  let lastStatus = 200;
  let rateLimitHeaders: Record<string, string> = {};
  const startedAt = Date.now();

  while (true) {
    const url = new URL(
      `${TROPHY_BASE_URL}/v1/users/${encodeURIComponent(accountId)}/npCommunicationIds/${encodeURIComponent(
        title.npCommunicationId
      )}/trophyGroups/${encodeURIComponent(trophyGroupId)}/trophies`
    );
    url.searchParams.set("npServiceName", title.npServiceName);
    url.searchParams.set("limit", String(limit));
    if (offset > 0) {
      url.searchParams.set("offset", String(offset));
    }

    let attempt = 0;
    let body: UserTrophiesEarnedForTitleResponse | null = null;

    while (attempt <= maxRetries) {
      attempt += 1;
      requestCount += 1;
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authorization.accessToken}`,
          "Content-Type": "application/json",
        },
      });
      lastStatus = res.status;

      const capturedHeaders: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        if (key.toLowerCase().includes("ratelimit") || key.toLowerCase() === "retry-after") {
          capturedHeaders[key] = value;
        }
      });
      if (Object.keys(capturedHeaders).length > 0) {
        rateLimitHeaders = capturedHeaders;
      }

      if (res.status === 429) {
        if (attempt > maxRetries) {
          throw new Error(
            `HTTP 429 Rate Limit em ${title.npCommunicationId} após ${maxRetries} tentativas. Headers: ${JSON.stringify(
              capturedHeaders
            )}`
          );
        }
        const nextAvail = res.headers.get("x-ratelimit-next-available");
        const retryAfter = res.headers.get("retry-after");
        let waitMs = 5000 * attempt;
        if (nextAvail) {
          const ts = Number.parseInt(nextAvail, 10);
          if (Number.isFinite(ts)) {
            const targetMs = ts > 1e12 ? ts : ts * 1000;
            waitMs = Math.max(1000, Math.min(60000, targetMs - Date.now() + 500));
          }
        } else if (retryAfter) {
          const sec = Number.parseInt(retryAfter, 10);
          if (Number.isFinite(sec)) {
            waitMs = Math.max(1000, Math.min(60000, sec * 1000));
          }
        }
        console.warn(
          `[429] Rate limit em ${title.name} (${title.npCommunicationId}). Aguardando ${Math.round(
            waitMs / 1000
          )}s...`
        );
        await sleep(waitMs);
        continue;
      }

      const json = (await res.json()) as UserTrophiesEarnedForTitleResponse & {
        error?: { code?: number; message?: string };
      };
      if (!res.ok || json.error) {
        throw new Error(
          `HTTP ${res.status} em ${title.npCommunicationId} (${title.name}): ${
            json.error?.message ?? "Erro desconhecido"
          }`
        );
      }

      body = json;
      break;
    }

    if (!body) {
      throw new Error(`Resposta vazia para ${title.npCommunicationId}`);
    }

    const batch = body.trophies ?? [];
    trophies.push(...batch);

    const nextOffset = body.nextOffset;
    if (
      typeof nextOffset !== "number" ||
      nextOffset <= offset ||
      batch.length === 0 ||
      trophies.length >= body.totalItemCount
    ) {
      break;
    }
    offset = nextOffset;
  }

  return {
    trophies,
    requestCount,
    lastStatus,
    rateLimitHeaders,
    elapsedMs: Date.now() - startedAt,
  };
}

export function computePlatinumTiming(
  title: TrophyTitleSnapshot,
  trophies: UserThinTrophy[],
  trophyGroupId: "default" | "all",
  context: {
    allPlatsByNormalizedName: Map<string, TrophyTitleSnapshot[]>;
    matchedGame?: GameSnapshot;
  }
): PlatinumTimingRecord {
  const earned = trophies.filter((t) => t.earned);
  let missingTimestampCount = 0;
  let minMs = Number.POSITIVE_INFINITY;
  let maxMs = Number.NEGATIVE_INFINITY;
  let firstIso: string | null = null;
  let lastIso: string | null = null;
  let platIso: string | null = null;
  let platMs: number | null = null;

  for (const t of earned) {
    if (!t.earnedDateTime) {
      missingTimestampCount += 1;
      continue;
    }
    const ms = Date.parse(t.earnedDateTime);
    if (Number.isNaN(ms)) {
      missingTimestampCount += 1;
      continue;
    }
    if (ms < minMs) {
      minMs = ms;
      firstIso = t.earnedDateTime;
    }
    if (ms > maxMs) {
      maxMs = ms;
      lastIso = t.earnedDateTime;
    }
    if (t.trophyType === "platinum") {
      platIso = t.earnedDateTime;
      platMs = ms;
    }
  }

  const hasValidRange = Number.isFinite(minMs) && platMs !== null;
  const durationSeconds = hasValidRange
    ? Math.max(0, Math.round((platMs! - minMs) / 1000))
    : null;
  const spanToLastTrophySeconds =
    Number.isFinite(minMs) && Number.isFinite(maxMs)
      ? Math.max(0, Math.round((maxMs - minMs) / 1000))
      : null;

  const isReliable = missingTimestampCount === 0 && durationSeconds !== null && earned.length > 0;

  // Heurística transparente para detectar auto-pop (ex: save transfer PS4 -> PS5)
  let isLikelyAutopop = false;
  let autopopReason: string | undefined;

  const sameNameStack = context.allPlatsByNormalizedName.get(normalizeTitleName(title.name)) ?? [];
  const hasEarlierStack = sameNameStack.some(
    (other) =>
      other.npCommunicationId !== title.npCommunicationId &&
      Date.parse(other.lastUpdatedDateTime) < Date.parse(title.lastUpdatedDateTime)
  );

  if (durationSeconds !== null) {
    if (durationSeconds <= 120 && earned.length >= 10) {
      isLikelyAutopop = true;
      autopopReason = `${earned.length} troféus em ${durationSeconds}s`;
    } else if (hasEarlierStack && durationSeconds <= 600) {
      isLikelyAutopop = true;
      autopopReason = `stack posterior em ${durationSeconds}s`;
    }
  }

  return {
    npCommunicationId: title.npCommunicationId,
    npServiceName: title.npServiceName,
    name: title.name,
    platform: title.platform,
    iconUrl: title.iconUrl,
    trophyGroupId,
    totalGroupTrophies: trophies.length,
    earnedGroupTrophies: earned.length,
    missingTimestampCount,
    firstTrophyEarnedAt: firstIso,
    platinumEarnedAt: platIso,
    lastTrophyEarnedAt: lastIso,
    durationSeconds,
    spanToLastTrophySeconds,
    isReliable,
    isLikelyAutopop,
    autopopReason,
    matchedPlayDurationSeconds: context.matchedGame?.playDurationSeconds,
    fetchedAt: new Date().toISOString(),
  };
}

function pickDiverseSample(
  plats: TrophyTitleSnapshot[],
  allByName: Map<string, TrophyTitleSnapshot[]>
): TrophyTitleSnapshot[] {
  const picked = new Map<string, TrophyTitleSnapshot>();
  const add = (item: TrophyTitleSnapshot | undefined) => {
    if (item && !picked.has(item.npCommunicationId)) {
      picked.set(item.npCommunicationId, item);
    }
  };

  // 1. PS3 com DLC (progress < 100)
  add(plats.find((p) => p.platform === "PS3" && p.progress < 100));
  // 2. PS3 antigo (100%)
  add(plats.find((p) => p.platform === "PS3" && p.progress === 100));
  // 3. PS Vita
  add(plats.find((p) => p.platform.includes("PSVITA")));
  // 4. Provável auto-pop PS5 (ex: Resident Evil 2 / 3 ou outro stack duplicado PS5)
  add(
    plats.find(
      (p) =>
        p.platform.includes("PS5") &&
        (allByName.get(normalizeTitleName(p.name))?.length ?? 0) > 1
    )
  );
  // 5. Segundo stack PS5
  add(
    plats.find(
      (p) =>
        p.platform.includes("PS5") &&
        !picked.has(p.npCommunicationId) &&
        (allByName.get(normalizeTitleName(p.name))?.length ?? 0) > 1
    )
  );
  // 6. Jogo notoriamente curto (ex: Jack N' Jill DX / Midnight Deluxe / Edith Finch)
  add(plats.find((p) => /jack n' jill/i.test(p.name)));
  add(plats.find((p) => /edith finch/i.test(p.name)));
  // 7. PS4 com DLC (progress < 100)
  add(plats.find((p) => p.platform === "PS4" && p.progress < 100));
  // 8. PS5 nativo recente
  add(
    [...plats]
      .filter((p) => p.platform === "PS5" && !picked.has(p.npCommunicationId))
      .sort((a, b) => b.lastUpdatedDateTime.localeCompare(a.lastUpdatedDateTime))[0]
  );
  // 9. PS5,PSPC (cross-platform)
  add(plats.find((p) => p.platform.includes("PSPC")));

  return [...picked.values()];
}

function printRanking(records: PlatinumTimingRecord[], title: string, topN = 15): void {
  console.log(`\n=== ${title} ===`);
  if (records.length === 0) {
    console.log("  (nenhum registro)");
    return;
  }
  for (const [idx, rec] of records.slice(0, topN).entries()) {
    const rank = String(idx + 1).padStart(2, " ");
    const dur = formatDurationHuman(rec.durationSeconds).padStart(12, " ");
    const play =
      rec.matchedPlayDurationSeconds !== undefined
        ? formatDurationHuman(rec.matchedPlayDurationSeconds).padStart(9, " ")
        : "      n/d";
    const flags: string[] = [];
    if (rec.isLikelyAutopop) flags.push(`AUTO-POP(${rec.autopopReason ?? "?"})`);
    if (!rec.isReliable) flags.push(`MISSING_TS(${rec.missingTimestampCount})`);
    const flagStr = flags.length > 0 ? ` [${flags.join(", ")}]` : "";
    console.log(
      `  #${rank} | ${dur} | play:${play} | ${rec.platform.padEnd(10)} | ${rec.name}${flagStr}`
    );
  }
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const snapshot = await loadLatestSnapshot(opts.player);
  const allTitles = snapshot.trophies?.titles ?? [];
  const platinums = allTitles.filter((t) => t.earnedTrophies.platinum > 0);

  const cachePath =
    opts.cachePath ??
    path.resolve("reports", `${snapshot.onlineId}-platinums-cache.json`);

  const existingCache = await readCache(cachePath);
  const cache: PlatinumCacheFile = existingCache ?? {
    schemaVersion: 1,
    onlineId: snapshot.onlineId,
    accountId: snapshot.accountId,
    trophyGroupId: opts.group,
    updatedAt: new Date().toISOString(),
    platinums: {},
  };

  const allByName = new Map<string, TrophyTitleSnapshot[]>();
  for (const p of platinums) {
    const k = normalizeTitleName(p.name);
    const list = allByName.get(k) ?? [];
    list.push(p);
    allByName.set(k, list);
  }

  const cachedCount = platinums.filter((p) => Boolean(cache.platinums[p.npCommunicationId])).length;
  const pendingAll = opts.refresh
    ? platinums
    : platinums.filter((p) => !cache.platinums[p.npCommunicationId]);

  console.log(`[Fastest Platinums Test] Jogador: ${snapshot.onlineId} (accountId=${snapshot.accountId})`);
  console.log(`  Snapshot base: ${snapshot.date} | Platinas totais: ${platinums.length}`);
  console.log(`  Cache (${cachePath}): ${cachedCount} já mapeadas, ${pendingAll.length} pendentes`);
  console.log(`  Grupo de troféus: "${opts.group}" | Delay: ${opts.delayMs}ms`);

  if (opts.dryRun) {
    const withDlc = platinums.filter((p) => p.progress < 100).length;
    const stacks = [...allByName.values()].filter((g) => g.length > 1);
    const estSeconds = Math.ceil((pendingAll.length * (opts.delayMs + 250)) / 1000);
    console.log(`\n[DRY-RUN] Diagnóstico offline:`);
    console.log(`  - Requisições necessárias no backfill único: ${pendingAll.length}`);
    console.log(`  - Tempo estimado do backfill (~${opts.delayMs}ms + latência): ~${formatDurationHuman(estSeconds)}`);
    console.log(`  - Custo em coletas diárias futuras: 0 req/dia (ou 1 req apenas no dia de nova platina)`);
    console.log(`  - Platinas com progress < 100% (têm DLC não completa): ${withDlc}`);
    console.log(`  - Grupos de jogos repetidos entre plataformas (stacks/possíveis auto-pops): ${stacks.length}`);

    const sample = pickDiverseSample(platinums, allByName);
    console.log(`\n  Amostra sugerida (--sample, ${sample.length} títulos):`);
    for (const s of sample) {
      console.log(`    - [${s.npServiceName}] ${s.platform.padEnd(10)} | ${s.npCommunicationId} | prog:${String(s.progress).padStart(3)}% | ${s.name}`);
    }

    const cachedRecords = Object.values(cache.platinums);
    if (cachedRecords.length > 0) {
      const sortedAll = [...cachedRecords]
        .filter((r) => r.durationSeconds !== null)
        .sort((a, b) => a.durationSeconds! - b.durationSeconds!);
      printRanking(sortedAll, "Ranking atual do cache (todos)", 15);
    }
    return;
  }

  let npsso = process.env.PSN_NPSSO?.trim();
  if (!npsso && opts.npssoFile) {
    npsso = (await fs.readFile(opts.npssoFile, "utf8")).trim();
  }
  if (!npsso) {
    throw new Error(
      "Informe PSN_NPSSO (via variável de ambiente ou --npsso-file <caminho>) ou use --dry-run."
    );
  }

  let queue = opts.sample
    ? pickDiverseSample(platinums, allByName).filter(
        (p) => opts.refresh || !cache.platinums[p.npCommunicationId]
      )
    : pendingAll;

  if (opts.limit !== undefined) {
    queue = queue.slice(0, opts.limit);
  }

  console.log(`\n[Live] Autenticando na PSN...`);
  const authorization = await authenticatePsn(npsso);
  const gameLookup = buildGameLookup(snapshot.games);

  console.log(`[Live] Buscando timestamps de ${queue.length} platinas...`);
  const runStart = Date.now();
  let totalRequests = 0;
  let succeeded = 0;
  let failed = 0;
  let observedRateLimitHeaders: Record<string, string> = {};

  for (let i = 0; i < queue.length; i += 1) {
    const title = queue[i];
    try {
      const res = await fetchEarnedTrophiesWithRateLimit(
        authorization,
        snapshot.accountId,
        title,
        opts.group
      );
      totalRequests += res.requestCount;
      if (Object.keys(res.rateLimitHeaders).length > 0) {
        observedRateLimitHeaders = res.rateLimitHeaders;
      }

      const record = computePlatinumTiming(title, res.trophies, opts.group, {
        allPlatsByNormalizedName: allByName,
        matchedGame: findMatchedGame(title, gameLookup),
      });

      cache.platinums[title.npCommunicationId] = record;
      succeeded += 1;

      const flag = record.isLikelyAutopop
        ? ` [AUTO-POP: ${record.autopopReason}]`
        : !record.isReliable
          ? ` [MISSING_TS: ${record.missingTimestampCount}]`
          : "";
      console.log(
        `  [${i + 1}/${queue.length}] ${formatDurationHuman(record.durationSeconds).padStart(
          12,
          " "
        )} | ${res.elapsedMs}ms | ${title.platform.padEnd(8)} | ${title.name}${flag}`
      );

      // Salva checkpoint a cada 5 itens
      if (succeeded % 5 === 0) {
        await writeCache(cachePath, cache);
      }
    } catch (err) {
      failed += 1;
      console.error(
        `  [${i + 1}/${queue.length}] ERRO em ${title.name} (${title.npCommunicationId}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    if (i < queue.length - 1 && opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  await writeCache(cachePath, cache);

  const totalElapsedMs = Date.now() - runStart;
  console.log(`\n[Resumo da execução]`);
  console.log(`  - Sucesso: ${succeeded} | Falhas: ${failed} | Requests HTTP: ${totalRequests}`);
  console.log(
    `  - Tempo total: ${(totalElapsedMs / 1000).toFixed(1)}s` +
      (totalRequests > 0 ? ` (média ${Math.round(totalElapsedMs / totalRequests)}ms/item incl. delay)` : "")
  );
  console.log(
    `  - Headers de rate-limit retornados pela PSN: ${
      Object.keys(observedRateLimitHeaders).length > 0
        ? JSON.stringify(observedRateLimitHeaders)
        : "(nenhum header x-ratelimit-* enviado pela API)"
    }`
  );
  console.log(`  - Cache salvo em: ${cachePath} (${Object.keys(cache.platinums).length}/${platinums.length} platinas)`);

  const allRecords = Object.values(cache.platinums);
  const reliableAll = allRecords
    .filter((r) => r.isReliable && r.durationSeconds !== null)
    .sort((a, b) => a.durationSeconds! - b.durationSeconds!);
  const reliableNoAutopop = reliableAll.filter((r) => !r.isLikelyAutopop);

  printRanking(reliableAll, "Platinas mais rápidas (com auto-pops)", 15);
  printRanking(reliableNoAutopop, "Platinas mais rápidas (sem auto-pops)", 15);

  const missingTs = allRecords.filter((r) => !r.isReliable);
  if (missingTs.length > 0) {
    console.log(`\n[Atenção] ${missingTs.length} platina(s) com timestamps ausentes/incompletos:`);
    for (const m of missingTs) {
      console.log(`  - ${m.platform} | ${m.name} (missingTimestampCount=${m.missingTimestampCount})`);
    }
  }
}

main().catch((err) => {
  console.error("[Fastest Platinums Test] Erro fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
