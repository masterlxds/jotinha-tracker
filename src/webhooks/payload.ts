import {
  buildDashboardDataFromSnapshots,
  computeChairThermometer,
  computeTouchGrass,
  formatDurationPt,
  type MoodKey,
} from "../dashboard/buildDashboardData.js";
import type {
  GameSnapshot,
  PlatinumCacheFile,
  PlayerDailySnapshot,
  TrophyCounts,
} from "../storage/types.js";
import type {
  DailyWebhookSummary,
  ResurrectedGame,
  WebhookEventsConfig,
} from "./types.js";

const DAY_MS = 24 * 3600 * 1000;
const CEMETERY_DAYS = 30;
const MAX_TELEGRAM_CAPTION_LEN = 980;
const MAX_DISCORD_GAMES = 6;
const MAX_DISCORD_RESURRECTED = 5;

const MOOD_COLORS: Record<MoodKey, number> = {
  chill: 0x06b6d4,
  grind: 0xf97316,
  marathon: 0xff2a85,
  plat: 0xfacc15,
};

export function isPublicHttpsUrl(raw?: string): boolean {
  if (!raw || typeof raw !== "string") {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".localhost")
  ) {
    return false;
  }
  return true;
}

function normalizeTitleName(name: string): string {
  return name.toLowerCase().replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
}

function trophyCountTotal(counts: TrophyCounts): number {
  return counts.bronze + counts.silver + counts.gold + counts.platinum;
}

function getReferenceMs(snapshot: PlayerDailySnapshot): number {
  const reference = new Date(snapshot.capturedAt);
  if (!Number.isNaN(reference.getTime())) {
    return reference.getTime();
  }
  const [year, month, day] = snapshot.date.split("-").map(Number);
  return Date.UTC(year, (month || 1) - 1, day || 1, 12, 0, 0);
}

interface AggregatedGameStats {
  maxLastPlayedMs: number;
  totalDurationSeconds: number;
  totalPlayCount: number;
}

function aggregateGamesByName(
  games: GameSnapshot[]
): Map<string, AggregatedGameStats> {
  const map = new Map<string, AggregatedGameStats>();
  for (const game of games) {
    const key = normalizeTitleName(game.name);
    if (!key) continue;

    let playedMs = 0;
    if (game.lastPlayedDateTime) {
      const parsed = new Date(game.lastPlayedDateTime).getTime();
      if (!Number.isNaN(parsed)) {
        playedMs = parsed;
      }
    }

    const duration = Number.isFinite(game.playDurationSeconds)
      ? Math.max(0, game.playDurationSeconds)
      : 0;
    const playCount = Number.isFinite(game.playCount)
      ? Math.max(0, game.playCount)
      : 0;

    const existing = map.get(key);
    if (existing) {
      if (playedMs > existing.maxLastPlayedMs) {
        existing.maxLastPlayedMs = playedMs;
      }
      existing.totalDurationSeconds += duration;
      existing.totalPlayCount += playCount;
    } else {
      map.set(key, {
        maxLastPlayedMs: playedMs,
        totalDurationSeconds: duration,
        totalPlayCount: playCount,
      });
    }
  }
  return map;
}

/**
 * Detecta jogos que estavam no Cemitério dos Dropados no `prevSnapshot`
 * (progresso < 100% e sem atividade nos 30 dias anteriores à captura)
 * e voltaram a registrar atividade no `latestSnapshot`.
 */
export function detectResurrectedGames(
  prevSnapshot: PlayerDailySnapshot,
  latestSnapshot: PlayerDailySnapshot
): ResurrectedGame[] {
  const prevTitles = prevSnapshot.trophies?.titles ?? [];
  const latestTitles = latestSnapshot.trophies?.titles ?? [];
  if (prevTitles.length === 0 || latestTitles.length === 0) {
    return [];
  }

  const referenceMs = getReferenceMs(prevSnapshot);
  const cutoffMs = referenceMs - CEMETERY_DAYS * DAY_MS;

  const prevGamesByName = aggregateGamesByName(prevSnapshot.games);
  const latestGamesByName = aggregateGamesByName(latestSnapshot.games);

  const latestTitleMap = new Map(
    latestTitles.map((title) => [title.npCommunicationId, title])
  );

  const resurrected: ResurrectedGame[] = [];

  for (const prevTitle of prevTitles) {
    if (prevTitle.progress >= 100) {
      continue;
    }

    const prevTrophyMsRaw = new Date(prevTitle.lastUpdatedDateTime).getTime();
    const prevTrophyMs = Number.isNaN(prevTrophyMsRaw) ? 0 : prevTrophyMsRaw;
    const key = normalizeTitleName(prevTitle.name);
    const prevGame = prevGamesByName.get(key);
    const prevPlayedMs = prevGame?.maxLastPlayedMs ?? 0;
    const prevLastActivityMs = Math.max(prevTrophyMs, prevPlayedMs);

    if (prevLastActivityMs > cutoffMs) {
      continue;
    }

    const latestTitle = latestTitleMap.get(prevTitle.npCommunicationId);
    if (!latestTitle) {
      continue;
    }

    const latestTrophyMsRaw = new Date(latestTitle.lastUpdatedDateTime).getTime();
    const latestTrophyMs = Number.isNaN(latestTrophyMsRaw)
      ? 0
      : latestTrophyMsRaw;

    const hasNewerTrophyUpdate = latestTrophyMs > prevTrophyMs;
    const hasEarnedTrophies =
      trophyCountTotal(latestTitle.earnedTrophies) >
      trophyCountTotal(prevTitle.earnedTrophies);

    const latestGame = latestGamesByName.get(key);
    const hasMorePlayDuration = Boolean(
      latestGame &&
        latestGame.totalDurationSeconds > (prevGame?.totalDurationSeconds ?? 0)
    );
    const hasMorePlayCount = Boolean(
      latestGame && latestGame.totalPlayCount > (prevGame?.totalPlayCount ?? 0)
    );
    const hasRecentPlay = Boolean(
      latestGame && latestGame.maxLastPlayedMs > cutoffMs
    );

    if (
      hasNewerTrophyUpdate ||
      hasEarnedTrophies ||
      hasMorePlayDuration ||
      hasMorePlayCount ||
      hasRecentPlay
    ) {
      const abandonedDays = Math.max(
        0,
        Math.floor((referenceMs - prevLastActivityMs) / DAY_MS)
      );
      resurrected.push({
        npCommunicationId: prevTitle.npCommunicationId,
        name: latestTitle.name,
        platform: latestTitle.platform,
        abandonedDays,
        progressAfter: latestTitle.progress,
      });
    }
  }

  return resurrected.sort(
    (a, b) => b.abandonedDays - a.abandonedDays || a.name.localeCompare(b.name)
  );
}

export function buildDailyWebhookSummary(
  snapshots: PlayerDailySnapshot[],
  platinumCache?: PlatinumCacheFile | null
): DailyWebhookSummary {
  if (snapshots.length === 0) {
    throw new Error(
      "Nenhum snapshot disponível para gerar resumo de webhook."
    );
  }

  const byDate = new Map<string, PlayerDailySnapshot>();
  for (const snap of snapshots) {
    byDate.set(snap.date, snap);
  }
  const sorted = [...byDate.values()].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const latestSnapshot = sorted[sorted.length - 1];
  const data = buildDashboardDataFromSnapshots(sorted, { platinumCache });
  const hero = data.hero;
  const latestDay = data.allTrackedDaysDesc[0];

  const matchingWeek = data.weeks.find((week) =>
    week.days.some((day) => day.date === hero.date)
  );
  const weekSeconds = matchingWeek?.totalWeekSeconds ?? hero.totalDeltaSeconds;

  const chair = computeChairThermometer(hero.totalDeltaSeconds);
  const touchGrass = computeTouchGrass(weekSeconds);

  const resurrectedGames =
    sorted.length >= 2
      ? detectResurrectedGames(sorted[sorted.length - 2], latestSnapshot)
      : [];

  const deltaTrophies = latestDay
    ? { ...latestDay.deltaTrophies }
    : { bronze: 0, silver: 0, gold: 0, platinum: 0 };

  const isPersonalRecord = Boolean(
    data.personalRecord &&
      data.personalRecord.date === hero.date &&
      hero.totalDeltaSeconds > 0
  );

  return {
    date: hero.date,
    snapshotDate: latestSnapshot.date,
    onlineId: data.onlineId,
    mood: hero.mood,
    moodLabel: hero.moodLabel,
    roundedHours: hero.roundedHours,
    durationFormatted: hero.durationFormatted,
    totalDeltaSeconds: hero.totalDeltaSeconds,
    games: (latestDay?.games ?? []).map((game) => ({
      name: game.name,
      platformLabel: game.platformLabel,
      deltaSeconds: game.deltaSeconds,
      durationFormatted: formatDurationPt(game.deltaSeconds),
      imageUrl: game.imageUrl,
    })),
    deltaTrophies,
    totalDeltaTrophies: trophyCountTotal(deltaTrophies),
    platinumGames: (latestDay?.platinumGames ?? []).map((plat) => ({
      name: plat.name,
      platform: plat.platform,
      platinumNumber: plat.platinumNumber,
      imageUrl: plat.imageUrl,
    })),
    isPersonalRecord,
    personalRecordDurationFormatted: isPersonalRecord
      ? data.personalRecord?.durationFormatted
      : undefined,
    resurrectedGames,
    chairHeadline: chair.headline,
    chairStatus: chair.status,
    touchGrassBadge: touchGrass.badge,
    touchGrassPct: touchGrass.pct,
    vaultTotalPlatinums: data.vault.trophies.platinum,
    vaultTotalTrophies: data.vault.trophies.total,
    vaultTrophyLevel: data.vault.trophyLevel,
  };
}

export function shouldDeliverToSubscription(
  events: WebhookEventsConfig,
  summary: DailyWebhookSummary
): boolean {
  return Boolean(
    events.dailySummary ||
      (events.platinum && summary.platinumGames.length > 0) ||
      (events.personalRecord && summary.isPersonalRecord) ||
      (events.cemeteryResurrection && summary.resurrectedGames.length > 0)
  );
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeOrigin(siteOrigin: string): string {
  return siteOrigin.trim().replace(/\/+$/, "");
}

function formatDatePtBr(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function buildDiscordEmbedPayload(
  summary: DailyWebhookSummary,
  siteOrigin: string,
  options?: { isTest?: boolean }
): {
  username: string;
  embeds: Array<Record<string, unknown>>;
} {
  const origin = normalizeOrigin(siteOrigin);
  const pageUrl = `${origin}/?date=${encodeURIComponent(summary.date)}`;
  const bannerUrl = `${origin}/api/banner/${summary.mood}`;
  const testPrefix = options?.isTest ? "[TESTE] " : "";

  const firstPlat = summary.platinumGames[0];
  const rawTitle = firstPlat
    ? `${testPrefix}🏆 PLATINA${
        firstPlat.platinumNumber ? ` #${firstPlat.platinumNumber}` : ""
      }! ${summary.onlineId} platinou ${firstPlat.name}`
    : `${testPrefix}🎮 ${summary.onlineId} jogou ${summary.roundedHours} h (${summary.durationFormatted})`;

  const gamesLines = summary.games
    .slice(0, MAX_DISCORD_GAMES)
    .map(
      (g) =>
        `• **${truncateText(g.name, 70)}** (${g.platformLabel}) — ${g.durationFormatted}`
    );
  const extraGames = Math.max(0, summary.games.length - MAX_DISCORD_GAMES);
  if (extraGames > 0) {
    gamesLines.push(`_+${extraGames} outro(s) jogo(s)_`);
  }
  const gamesValue =
    gamesLines.length > 0
      ? truncateText(gamesLines.join("\n"), 1024)
      : "Sem sessões registradas neste dia.";

  const trophiesValue =
    summary.totalDeltaTrophies > 0
      ? `🏆 ${summary.deltaTrophies.platinum} · 🥇 ${summary.deltaTrophies.gold} · 🥈 ${summary.deltaTrophies.silver} · 🥉 ${summary.deltaTrophies.bronze} (${summary.totalDeltaTrophies} no total)`
      : "Nenhum troféu novo";

  const fields: Array<{ name: string; value: string; inline: boolean }> = [
    { name: "Jogos do dia", value: gamesValue, inline: false },
    { name: "Troféus ganhos", value: trophiesValue, inline: true },
    {
      name: "Termômetro do Sofá",
      value: `${summary.chairHeadline}\n${summary.chairStatus}`,
      inline: true,
    },
    {
      name: "Touch Grass Meter",
      value: `${summary.touchGrassBadge} (${summary.touchGrassPct}%)`,
      inline: true,
    },
    {
      name: "Cofre PSN",
      value: `Nível ${summary.vaultTrophyLevel} · ${summary.vaultTotalPlatinums} platinas · ${summary.vaultTotalTrophies.toLocaleString("pt-BR")} troféus`,
      inline: false,
    },
  ];

  if (summary.isPersonalRecord) {
    fields.push({
      name: "Recorde pessoal",
      value: `Novo recorde diário registrado: **${
        summary.personalRecordDurationFormatted ?? summary.durationFormatted
      }**!`,
      inline: false,
    });
  }

  if (summary.resurrectedGames.length > 0) {
    const resLines = summary.resurrectedGames
      .slice(0, MAX_DISCORD_RESURRECTED)
      .map(
        (g) =>
          `• **${truncateText(g.name, 70)}** (${g.platform}) — parado há ${g.abandonedDays}d · ${g.progressAfter}%`
      );
    const extraRes = Math.max(
      0,
      summary.resurrectedGames.length - MAX_DISCORD_RESURRECTED
    );
    if (extraRes > 0) {
      resLines.push(`_+${extraRes} outro(s) jogo(s)_`);
    }
    fields.push({
      name: "Ressurreição do Cemitério",
      value: truncateText(resLines.join("\n"), 1024),
      inline: false,
    });
  }

  const embed: Record<string, unknown> = {
    title: truncateText(rawTitle, 256),
    description: `Resumo do dia **${formatDatePtBr(summary.date)}** · Humor: **${summary.moodLabel}**`,
    color: MOOD_COLORS[summary.mood],
    fields,
    footer: {
      text: `Jotinha Tracker · Snapshot ${summary.snapshotDate}`,
    },
  };

  if (isPublicHttpsUrl(pageUrl)) {
    embed.url = pageUrl;
  }

  if (isPublicHttpsUrl(bannerUrl)) {
    embed.image = { url: bannerUrl };
  }

  const thumbUrl = firstPlat?.imageUrl ?? summary.games[0]?.imageUrl;
  if (isPublicHttpsUrl(thumbUrl)) {
    embed.thumbnail = { url: thumbUrl };
  }

  return {
    username: "Jotinha Tracker",
    embeds: [embed],
  };
}

export function buildDiscordWelcomePayload(
  label: string,
  siteOrigin: string
): {
  username: string;
  embeds: Array<Record<string, unknown>>;
} {
  const origin = normalizeOrigin(siteOrigin);
  const displayLabel = label.trim() || "este canal";
  const embed: Record<string, unknown> = {
    title: "✅ Jotinha Tracker conectado!",
    description: `Tudo pronto! O destino **${truncateText(
      displayLabel,
      60
    )}** foi cadastrado e receberá os alertas configurados (resumo diário, platinas, recordes pessoais e ressurreições do cemitério).`,
    color: MOOD_COLORS.chill,
    footer: {
      text: "Jotinha Tracker · Notificações automáticas",
    },
  };

  if (isPublicHttpsUrl(origin)) {
    embed.url = origin;
  }

  return {
    username: "Jotinha Tracker",
    embeds: [embed],
  };
}

export function buildTelegramMessageHtml(
  summary: DailyWebhookSummary,
  siteOrigin: string,
  options?: { isTest?: boolean }
): string {
  const origin = normalizeOrigin(siteOrigin);
  const pageUrl = `${origin}/?date=${encodeURIComponent(summary.date)}`;
  const testPrefix = options?.isTest ? "[TESTE] " : "";

  const firstPlat = summary.platinumGames[0];
  const header = firstPlat
    ? `<b>${testPrefix}🏆 PLATINA${
        firstPlat.platinumNumber ? ` #${firstPlat.platinumNumber}` : ""
      }! ${escapeTelegramHtml(truncateText(firstPlat.name, 48))}</b>`
    : `<b>${testPrefix}🎮 ${escapeTelegramHtml(
        truncateText(summary.onlineId, 32)
      )} jogou ${summary.roundedHours} h (${escapeTelegramHtml(
        summary.durationFormatted
      )})</b>`;

  const lines: string[] = [
    header,
    `📅 ${formatDatePtBr(summary.date)} · ${escapeTelegramHtml(summary.moodLabel)}`,
  ];

  const tailLines: string[] = [];

  if (summary.totalDeltaTrophies > 0) {
    tailLines.push(
      `🏆 ${summary.deltaTrophies.platinum} · 🥇 ${summary.deltaTrophies.gold} · 🥈 ${summary.deltaTrophies.silver} · 🥉 ${summary.deltaTrophies.bronze}`
    );
  }

  if (summary.isPersonalRecord) {
    tailLines.push(
      `🔥 Recorde pessoal: <b>${escapeTelegramHtml(
        summary.personalRecordDurationFormatted ?? summary.durationFormatted
      )}</b>!`
    );
  }

  if (summary.resurrectedGames.length > 0) {
    const firstRes = summary.resurrectedGames[0];
    const extraRes = summary.resurrectedGames.length - 1;
    const resSuffix = extraRes > 0 ? ` (+${extraRes})` : "";
    tailLines.push(
      `🪦 Ressuscitou: <b>${escapeTelegramHtml(
        truncateText(firstRes.name, 40)
      )}</b> (${firstRes.abandonedDays}d parado)${resSuffix}`
    );
  }

  tailLines.push(
    `🛋 Sofá: ${escapeTelegramHtml(summary.chairHeadline)}`,
    `🌿 Touch Grass: ${escapeTelegramHtml(summary.touchGrassBadge)} (${summary.touchGrassPct}%)`,
    `🏛 Cofre: Nv ${summary.vaultTrophyLevel} · ${summary.vaultTotalPlatinums} platinas · ${summary.vaultTotalTrophies.toLocaleString("pt-BR")} troféus`
  );

  if (isPublicHttpsUrl(pageUrl)) {
    tailLines.push(`<a href="${escapeTelegramHtml(pageUrl)}">Abrir painel</a>`);
  }

  const tailBlock = tailLines.join("\n");
  const gameLines: string[] = [];
  const maxGames = 4;

  for (let i = 0; i < Math.min(summary.games.length, maxGames); i += 1) {
    const g = summary.games[i];
    const candidateLine = `• ${escapeTelegramHtml(
      truncateText(g.name, 44)
    )} (${escapeTelegramHtml(g.platformLabel)}) — ${escapeTelegramHtml(
      g.durationFormatted
    )}`;
    const nextGames = [...gameLines, candidateLine];
    const extraCount = summary.games.length - nextGames.length;
    const extraSuffix = extraCount > 0 ? `\n<i>+${extraCount} jogo(s)</i>` : "";
    const candidate = `${lines.join("\n")}\n\n${nextGames.join("\n")}${extraSuffix}\n\n${tailBlock}`;
    if (candidate.length <= MAX_TELEGRAM_CAPTION_LEN) {
      gameLines.push(candidateLine);
    } else {
      break;
    }
  }

  const extraGames = summary.games.length - gameLines.length;
  let middle = "";
  if (gameLines.length > 0) {
    middle = gameLines.join("\n");
    if (extraGames > 0) {
      middle += `\n<i>+${extraGames} jogo(s)</i>`;
    }
  } else if (summary.games.length === 0) {
    middle = "Sem sessões registradas neste dia.";
  }

  const sections = middle
    ? [lines.join("\n"), middle, tailBlock]
    : [lines.join("\n"), tailBlock];
  const full = sections.join("\n\n");

  if (full.length <= MAX_TELEGRAM_CAPTION_LEN) {
    return full;
  }

  // Salvaguarda extrema: retorna apenas cabeçalho + bloco final (sem cortar tags)
  const compact = [lines.join("\n"), tailBlock].join("\n\n");
  if (compact.length <= MAX_TELEGRAM_CAPTION_LEN) {
    return compact;
  }
  return [header, `📅 ${formatDatePtBr(summary.date)} · ${escapeTelegramHtml(summary.moodLabel)}`].join("\n");
}

export function buildTelegramWelcomeHtml(
  label: string,
  siteOrigin: string
): string {
  const origin = normalizeOrigin(siteOrigin);
  const displayLabel = escapeTelegramHtml(
    truncateText(label.trim() || "este chat", 60)
  );
  const lines = [
    "<b>✅ Jotinha Tracker conectado!</b>",
    `O destino <b>${displayLabel}</b> foi cadastrado e receberá os alertas configurados (resumo diário, platinas, recordes pessoais e ressurreições do cemitério).`,
  ];

  if (isPublicHttpsUrl(origin)) {
    lines.push(`<a href="${escapeTelegramHtml(origin)}">Abrir Jotinha Tracker</a>`);
  }

  return lines.join("\n\n");
}
