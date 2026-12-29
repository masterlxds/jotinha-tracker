import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeEvents,
  safeTokenEquals,
  sanitizeLabel,
  validateDiscordWebhookUrl,
  validateTelegramBotToken,
  validateTelegramChatId,
} from "../src/webhooks/validation.js";
import {
  buildDailyWebhookSummary,
  buildDiscordEmbedPayload,
  buildTelegramMessageHtml,
  detectResurrectedGames,
  isPublicHttpsUrl,
  shouldDeliverToSubscription,
} from "../src/webhooks/payload.js";
import { MemoryWebhookStore } from "../src/webhooks/store.js";
import { dispatchDailyWebhooks } from "../src/webhooks/dispatcher.js";
import type {
  DailyWebhookSummary,
  StoredWebhookSubscription,
  WebhookEventsConfig,
} from "../src/webhooks/types.js";
import type {
  PlayerDailySnapshot,
  TrophyCounts,
  TrophyTitleSnapshot,
} from "../src/storage/types.js";

const VALID_DISCORD_ID = "123456789012345678";
const VALID_DISCORD_TOKEN = "abcdefghijklmnopqrstuvwxyz0123456789";

function makeTrophyCounts(partial: Partial<TrophyCounts> = {}): TrophyCounts {
  return {
    bronze: partial.bronze ?? 0,
    silver: partial.silver ?? 0,
    gold: partial.gold ?? 0,
    platinum: partial.platinum ?? 0,
  };
}

function makeTitleSnapshot(
  overrides: Partial<TrophyTitleSnapshot> & {
    npCommunicationId: string;
    name: string;
  }
): TrophyTitleSnapshot {
  return {
    npCommunicationId: overrides.npCommunicationId,
    npServiceName: overrides.npServiceName ?? "trophy2",
    name: overrides.name,
    platform: overrides.platform ?? "PS5",
    iconUrl: overrides.iconUrl,
    progress: overrides.progress ?? 50,
    definedTrophies:
      overrides.definedTrophies ??
      makeTrophyCounts({ bronze: 20, silver: 5, gold: 2, platinum: 1 }),
    earnedTrophies: overrides.earnedTrophies ?? makeTrophyCounts({ bronze: 5 }),
    lastUpdatedDateTime: overrides.lastUpdatedDateTime ?? "2026-04-01T12:00:00Z",
  };
}

function makeSnapshot(
  date: string,
  games: Array<{
    titleId: string;
    name: string;
    category?: string;
    imageUrl?: string;
    seconds: number;
    sessions: number;
    lastPlayedDateTime?: string | null;
  }>,
  trophies?: PlayerDailySnapshot["trophies"],
  capturedAt?: string
): PlayerDailySnapshot {
  return {
    schemaVersion: 1,
    date,
    capturedAt: capturedAt ?? `${date}T07:17:00.000Z`,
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
      lastPlayedDateTime:
        g.lastPlayedDateTime !== undefined
          ? g.lastPlayedDateTime
          : `${date}T02:00:00Z`,
    })),
    trophies,
  };
}

function makeSummary(
  overrides: Partial<DailyWebhookSummary> = {}
): DailyWebhookSummary {
  return {
    date: "2026-04-02",
    snapshotDate: "2026-04-03",
    onlineId: "J-Gates1",
    mood: "chill",
    moodLabel: "Jogatina Tranquila",
    roundedHours: 2,
    durationFormatted: "1h 45m",
    totalDeltaSeconds: 6300,
    games: [
      {
        name: "Astro Bot",
        platformLabel: "PS5",
        deltaSeconds: 6300,
        durationFormatted: "1h 45m",
        imageUrl: "https://cdn.example.com/astro.jpg",
      },
    ],
    deltaTrophies: { bronze: 2, silver: 1, gold: 0, platinum: 0 },
    totalDeltaTrophies: 3,
    platinumGames: [],
    isPersonalRecord: false,
    personalRecordDurationFormatted: undefined,
    resurrectedGames: [],
    chairHeadline: "Cadeira morna",
    chairStatus: "Sessão leve",
    touchGrassBadge: "Equilibrado",
    touchGrassPct: 40,
    vaultTotalPlatinums: 12,
    vaultTotalTrophies: 1250,
    vaultTrophyLevel: 310,
    ...overrides,
  };
}

function makeStoredSub(
  overrides: Partial<StoredWebhookSubscription> & {
    id: string;
    kind: "discord" | "telegram";
  }
): StoredWebhookSubscription {
  return {
    id: overrides.id,
    kind: overrides.kind,
    label: overrides.label ?? `Destino ${overrides.id}`,
    maskedTarget: overrides.maskedTarget ?? "Masked",
    targetHash: overrides.targetHash ?? `hash-${overrides.id}`,
    manageTokenHash: overrides.manageTokenHash ?? `manage-${overrides.id}`,
    events: overrides.events ?? {
      dailySummary: true,
      platinum: true,
      personalRecord: true,
      cemeteryResurrection: true,
    },
    createdAt: overrides.createdAt ?? "2026-04-01T00:00:00.000Z",
    discordUrl: overrides.discordUrl,
    telegramChatId: overrides.telegramChatId,
    telegramBotToken: overrides.telegramBotToken,
    usesOfficialTelegramBot: overrides.usesOfficialTelegramBot,
  };
}

describe("webhooks validation (anti-SSRF e helpers)", () => {
  it("validateDiscordWebhookUrl aceita hosts oficiais, remove query/fragment e mascara últimos 4 dígitos", () => {
    const hosts = [
      "discord.com",
      "ptb.discord.com",
      "canary.discord.com",
      "discordapp.com",
      "DISCORD.COM",
    ];

    for (const host of hosts) {
      const raw = `  https://${host}/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}?wait=true&thread_id=123#section  `;
      const result = validateDiscordWebhookUrl(raw);
      assert.equal(result.ok, true, `Esperava aceitar host ${host}`);
      if (result.ok) {
        assert.equal(
          result.url,
          `https://${host.toLowerCase()}/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`
        );
        assert.equal(result.maskedTarget, "Discord · ...6789");
      }
    }
  });

  it("validateDiscordWebhookUrl rejeita HTTP, host falso, IP, userinfo, porta e path inválido", () => {
    const invalidUrls = [
      `http://discord.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      `https://discord.com.evil.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      `https://127.0.0.1/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      `https://user:pass@discord.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      `https://discord.com:8443/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      "https://discord.com/api/webhooks/12345/curto",
      `https://discord.com/other/path/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      "not-a-url",
      "",
    ];

    for (const url of invalidUrls) {
      const result = validateDiscordWebhookUrl(url);
      assert.equal(result.ok, false, `Esperava rejeitar URL: ${url}`);
    }
  });

  it("validateTelegramChatId aceita ID positivo e negativo de grupo e rejeita inválidos", () => {
    const pos = validateTelegramChatId(" 123456789 ");
    assert.equal(pos.ok, true);
    if (pos.ok) {
      assert.equal(pos.chatId, "123456789");
      assert.equal(pos.maskedTarget, "Telegram · Chat ...6789");
    }

    const group = validateTelegramChatId("-1001234567890");
    assert.equal(group.ok, true);
    if (group.ok) {
      assert.equal(group.chatId, "-1001234567890");
      assert.equal(group.maskedTarget, "Telegram · Chat ...7890");
    }

    assert.equal(validateTelegramChatId("abc12345").ok, false);
    assert.equal(validateTelegramChatId("12345a").ok, false);
    assert.equal(validateTelegramChatId("1234").ok, false);
    assert.equal(validateTelegramChatId("-123").ok, false);
  });

  it("validateTelegramBotToken aceita formato válido e rejeita formatos inválidos", () => {
    const validToken = "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef";
    const ok = validateTelegramBotToken(`  ${validToken}  `);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.botToken, validToken);
    }

    assert.equal(
      validateTelegramBotToken("abc123:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef").ok,
      false
    );
    assert.equal(validateTelegramBotToken("123456789:short").ok, false);
    assert.equal(validateTelegramBotToken("sem-dois-pontos").ok, false);
    assert.equal(validateTelegramBotToken("").ok, false);
  });

  it("sanitizeLabel faz trim, remove caracteres de controle e limita a 40 caracteres", () => {
    assert.equal(
      sanitizeLabel("  Meu\u0000 Canal\u0007   PSN \n\t  "),
      "Meu Canal PSN"
    );
    const longLabel = "A".repeat(60);
    const sanitized = sanitizeLabel(`  ${longLabel}  `);
    assert.equal(sanitized.length, 40);
    assert.equal(sanitized, "A".repeat(40));
    assert.equal(sanitizeLabel(undefined), "");
  });

  it("normalizeEvents trata omitido, todos false e parcial válido", () => {
    const omitted = normalizeEvents(undefined);
    assert.deepEqual(omitted, {
      ok: true,
      events: {
        dailySummary: true,
        platinum: true,
        personalRecord: true,
        cemeteryResurrection: true,
      },
    });

    const allFalse = normalizeEvents({
      dailySummary: false,
      platinum: false,
      personalRecord: false,
      cemeteryResurrection: false,
    });
    assert.equal(allFalse.ok, false);

    const partial = normalizeEvents({ platinum: true });
    assert.deepEqual(partial, {
      ok: true,
      events: {
        dailySummary: false,
        platinum: true,
        personalRecord: false,
        cemeteryResurrection: false,
      },
    });
  });

  it("safeTokenEquals compara com segurança em tempo constante", () => {
    assert.equal(safeTokenEquals("secret-token-123", "secret-token-123"), true);
    assert.equal(safeTokenEquals("secret-token-123", "secret-token-124"), false);
    assert.equal(safeTokenEquals("secret-token-123", "short"), false);
  });
});

describe("detectResurrectedGames", () => {
  it("detecta jogo incompleto (<100%) inativo há >30 dias que ganha atividade no snapshot mais recente", () => {
    const prevCapturedAt = "2026-04-01T07:17:00.000Z";
    const latestCapturedAt = "2026-04-02T07:17:00.000Z";
    const oldDate = "2026-02-01T12:00:00.000Z"; // ~59 dias antes

    const prev = makeSnapshot(
      "2026-04-01",
      [
        {
          titleId: "PPSA00001_00",
          name: "Elden Ring",
          seconds: 36000,
          sessions: 10,
          lastPlayedDateTime: oldDate,
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 10,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ bronze: 10 }),
          totalEarned: 10,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00001_00",
            name: "Elden Ring",
            progress: 45,
            earnedTrophies: makeTrophyCounts({ bronze: 10 }),
            lastUpdatedDateTime: oldDate,
          }),
        ],
      },
      prevCapturedAt
    );

    const latest = makeSnapshot(
      "2026-04-02",
      [
        {
          titleId: "PPSA00001_00",
          name: "Elden Ring",
          seconds: 43200,
          sessions: 11,
          lastPlayedDateTime: "2026-04-02T01:00:00.000Z",
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 15,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ bronze: 11 }),
          totalEarned: 11,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00001_00",
            name: "Elden Ring",
            progress: 48,
            earnedTrophies: makeTrophyCounts({ bronze: 11 }),
            lastUpdatedDateTime: "2026-04-02T01:00:00.000Z",
          }),
        ],
      },
      latestCapturedAt
    );

    const resurrected = detectResurrectedGames(prev, latest);
    assert.equal(resurrected.length, 1);
    assert.equal(resurrected[0].npCommunicationId, "NPWR00001_00");
    assert.equal(resurrected[0].name, "Elden Ring");
    assert.equal(resurrected[0].progressAfter, 48);
    assert.ok(resurrected[0].abandonedDays > 30);
  });

  it("NÃO detecta jogo incompleto que já estava ativo nos últimos 30 dias", () => {
    const prevCapturedAt = "2026-04-01T07:17:00.000Z";
    const latestCapturedAt = "2026-04-02T07:17:00.000Z";
    const recentDate = "2026-03-20T12:00:00.000Z"; // 12 dias antes

    const prev = makeSnapshot(
      "2026-04-01",
      [
        {
          titleId: "PPSA00002_00",
          name: "Hollow Knight",
          seconds: 10000,
          sessions: 5,
          lastPlayedDateTime: recentDate,
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 10,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ bronze: 5 }),
          totalEarned: 5,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00002_00",
            name: "Hollow Knight",
            progress: 30,
            earnedTrophies: makeTrophyCounts({ bronze: 5 }),
            lastUpdatedDateTime: recentDate,
          }),
        ],
      },
      prevCapturedAt
    );

    const latest = makeSnapshot(
      "2026-04-02",
      [
        {
          titleId: "PPSA00002_00",
          name: "Hollow Knight",
          seconds: 13600,
          sessions: 6,
          lastPlayedDateTime: "2026-04-02T01:00:00.000Z",
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 12,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ bronze: 6 }),
          totalEarned: 6,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00002_00",
            name: "Hollow Knight",
            progress: 35,
            earnedTrophies: makeTrophyCounts({ bronze: 6 }),
            lastUpdatedDateTime: "2026-04-02T01:00:00.000Z",
          }),
        ],
      },
      latestCapturedAt
    );

    assert.deepEqual(detectResurrectedGames(prev, latest), []);
  });

  it("NÃO detecta jogo já 100% completo inativo há >30 dias que reaparece", () => {
    const prevCapturedAt = "2026-04-01T07:17:00.000Z";
    const latestCapturedAt = "2026-04-02T07:17:00.000Z";
    const oldDate = "2026-01-10T12:00:00.000Z";

    const prev = makeSnapshot(
      "2026-04-01",
      [
        {
          titleId: "PPSA00003_00",
          name: "Spider-Man 2",
          seconds: 90000,
          sessions: 25,
          lastPlayedDateTime: oldDate,
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 10,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ platinum: 1, bronze: 20 }),
          totalEarned: 21,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00003_00",
            name: "Spider-Man 2",
            progress: 100,
            earnedTrophies: makeTrophyCounts({ platinum: 1, bronze: 20 }),
            lastUpdatedDateTime: oldDate,
          }),
        ],
      },
      prevCapturedAt
    );

    const latest = makeSnapshot(
      "2026-04-02",
      [
        {
          titleId: "PPSA00003_00",
          name: "Spider-Man 2",
          seconds: 93600,
          sessions: 26,
          lastPlayedDateTime: "2026-04-02T01:00:00.000Z",
        },
      ],
      {
        summary: {
          trophyLevel: 300,
          progress: 10,
          tier: 1,
          earnedTrophies: makeTrophyCounts({ platinum: 1, bronze: 20 }),
          totalEarned: 21,
        },
        totalTitles: 1,
        titles: [
          makeTitleSnapshot({
            npCommunicationId: "NPWR00003_00",
            name: "Spider-Man 2",
            progress: 100,
            earnedTrophies: makeTrophyCounts({ platinum: 1, bronze: 20 }),
            lastUpdatedDateTime: oldDate,
          }),
        ],
      },
      latestCapturedAt
    );

    assert.deepEqual(detectResurrectedGames(prev, latest), []);
  });
});

describe("shouldDeliverToSubscription", () => {
  const onlyEvent = (
    key: keyof WebhookEventsConfig
  ): WebhookEventsConfig => ({
    dailySummary: key === "dailySummary",
    platinum: key === "platinum",
    personalRecord: key === "personalRecord",
    cemeteryResurrection: key === "cemeteryResurrection",
  });

  it("dia comum sem eventos especiais entrega apenas se dailySummary for true", () => {
    const commonSummary = makeSummary();
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("dailySummary"), commonSummary),
      true
    );
    assert.equal(
      shouldDeliverToSubscription(
        {
          dailySummary: false,
          platinum: true,
          personalRecord: true,
          cemeteryResurrection: true,
        },
        commonSummary
      ),
      false
    );
  });

  it("dia com platina entrega se platinum for true mesmo com dailySummary false", () => {
    const platSummary = makeSummary({
      platinumGames: [{ name: "Bloodborne", platform: "PS4", platinumNumber: 13 }],
    });
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("platinum"), platSummary),
      true
    );
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("personalRecord"), platSummary),
      false
    );
  });

  it("dia com recorde pessoal entrega se personalRecord for true", () => {
    const recordSummary = makeSummary({
      isPersonalRecord: true,
      personalRecordDurationFormatted: "8h 15m",
    });
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("personalRecord"), recordSummary),
      true
    );
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("platinum"), recordSummary),
      false
    );
  });

  it("dia com ressurreição do cemitério entrega se cemeteryResurrection for true", () => {
    const resSummary = makeSummary({
      resurrectedGames: [
        {
          npCommunicationId: "NPWR00001_00",
          name: "Returnal",
          platform: "PS5",
          abandonedDays: 45,
          progressAfter: 60,
        },
      ],
    });
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("cemeteryResurrection"), resSummary),
      true
    );
    assert.equal(
      shouldDeliverToSubscription(onlyEvent("platinum"), resSummary),
      false
    );
  });
});

describe("payload builders (Discord e Telegram)", () => {
  it("escapa HTML (<, >, &) no Telegram em nomes de jogos", () => {
    const summary = makeSummary({
      games: [
        {
          name: "Ratchet & Clank <Rift> & More",
          platformLabel: "PS5",
          deltaSeconds: 3600,
          durationFormatted: "1h",
        },
      ],
    });

    const html = buildTelegramMessageHtml(
      summary,
      "https://jotinha.example.com"
    );
    assert.ok(html.includes("Ratchet &amp; Clank &lt;Rift&gt; &amp; More"));
    assert.equal(html.includes("<Rift>"), false);
  });

  it("inclui prefixo [TESTE] em Discord e Telegram quando isTest é true", () => {
    const summary = makeSummary();
    const discord = buildDiscordEmbedPayload(
      summary,
      "https://jotinha.example.com",
      { isTest: true }
    );
    const telegram = buildTelegramMessageHtml(
      summary,
      "https://jotinha.example.com",
      { isTest: true }
    );

    assert.ok(String(discord.embeds[0].title).startsWith("[TESTE] "));
    assert.ok(telegram.includes("<b>[TESTE] "));
  });

  it("destaca platina, recorde pessoal e ressurreição em Discord e Telegram", () => {
    const summary = makeSummary({
      mood: "plat",
      moodLabel: "Parabéns pela platina",
      platinumGames: [
        {
          name: "Sekiro",
          platform: "PS4",
          platinumNumber: 20,
          imageUrl: "https://cdn.example.com/sekiro.jpg",
        },
      ],
      isPersonalRecord: true,
      personalRecordDurationFormatted: "9h 30m",
      resurrectedGames: [
        {
          npCommunicationId: "NPWR00099_00",
          name: "Nioh 2",
          platform: "PS5",
          abandonedDays: 62,
          progressAfter: 72,
        },
      ],
    });

    const discord = buildDiscordEmbedPayload(
      summary,
      "https://jotinha.example.com"
    );
    const embed = discord.embeds[0] as {
      title: string;
      fields: Array<{ name: string; value: string }>;
    };
    assert.ok(embed.title.includes("PLATINA #20"));
    assert.ok(embed.title.includes("Sekiro"));
    assert.ok(
      embed.fields.some(
        (f) => f.name === "Recorde pessoal" && f.value.includes("9h 30m")
      )
    );
    assert.ok(
      embed.fields.some(
        (f) =>
          f.name === "Ressurreição do Cemitério" &&
          f.value.includes("Nioh 2") &&
          f.value.includes("62d")
      )
    );

    const telegram = buildTelegramMessageHtml(
      summary,
      "https://jotinha.example.com"
    );
    assert.ok(telegram.includes("PLATINA #20"));
    assert.ok(telegram.includes("Sekiro"));
    assert.ok(telegram.includes("Recorde pessoal: <b>9h 30m</b>"));
    assert.ok(telegram.includes("Ressuscitou: <b>Nioh 2</b> (62d parado)"));
  });

  it("isPublicHttpsUrl omite image/url/thumbnail no Discord e link no Telegram para http://localhost:3000", () => {
    assert.equal(isPublicHttpsUrl("http://localhost:3000"), false);
    assert.equal(isPublicHttpsUrl("https://127.0.0.1/api/banner/chill"), false);
    assert.equal(isPublicHttpsUrl("https://jotinha.example.com"), true);

    const summary = makeSummary({
      games: [
        {
          name: "Astro Bot",
          platformLabel: "PS5",
          deltaSeconds: 3600,
          durationFormatted: "1h",
          imageUrl: "http://localhost:3000/thumb.png",
        },
      ],
    });

    const localDiscord = buildDiscordEmbedPayload(
      summary,
      "http://localhost:3000"
    );
    assert.equal(localDiscord.embeds[0].url, undefined);
    assert.equal(localDiscord.embeds[0].image, undefined);
    assert.equal(localDiscord.embeds[0].thumbnail, undefined);

    const publicDiscord = buildDiscordEmbedPayload(
      makeSummary(),
      "https://jotinha.example.com"
    );
    assert.equal(
      publicDiscord.embeds[0].url,
      "https://jotinha.example.com/?date=2026-04-02"
    );
    assert.deepEqual(publicDiscord.embeds[0].image, {
      url: "https://jotinha.example.com/api/banner/chill",
    });
    assert.deepEqual(publicDiscord.embeds[0].thumbnail, {
      url: "https://cdn.example.com/astro.jpg",
    });

    const localTelegram = buildTelegramMessageHtml(
      summary,
      "http://localhost:3000"
    );
    assert.equal(localTelegram.includes("Abrir painel"), false);

    const publicTelegram = buildTelegramMessageHtml(
      summary,
      "https://jotinha.example.com"
    );
    assert.ok(publicTelegram.includes("Abrir painel"));
  });

  it("mantém Telegram HTML com no máximo 980 caracteres mesmo com conteúdo longo", () => {
    const longGames = Array.from({ length: 12 }, (_, idx) => ({
      name: `Jogo Muito Longo Com Nome Extenso Número ${idx + 1} Edição Especial <Deluxe> & Mais`,
      platformLabel: "PS5",
      deltaSeconds: 7200,
      durationFormatted: "2h 00m",
    }));

    const summary = makeSummary({
      onlineId: "JogadorComOnlineIdBemLongoParaTestarLimite",
      games: longGames,
      platinumGames: [
        {
          name: "Nome de Jogo Extremamente Longo Para Platina Especial",
          platform: "PS5",
          platinumNumber: 99,
        },
      ],
      isPersonalRecord: true,
      personalRecordDurationFormatted: "14h 59m",
      resurrectedGames: [
        {
          npCommunicationId: "NPWR99999_00",
          name: "Outro Jogo Com Nome Enorme Que Ressuscitou Do Cemitério",
          platform: "PS5",
          abandonedDays: 120,
          progressAfter: 85,
        },
        {
          npCommunicationId: "NPWR99998_00",
          name: "Segundo Ressuscitado",
          platform: "PS4",
          abandonedDays: 90,
          progressAfter: 50,
        },
      ],
    });

    const html = buildTelegramMessageHtml(
      summary,
      "https://jotinha-tracker-muito-longo.example.com/subpath"
    );
    assert.ok(
      html.length <= 980,
      `Esperava <= 980 caracteres, recebeu ${html.length}`
    );
  });
});

describe("dispatchDailyWebhooks", () => {
  function makeCommonDaySnapshots(): PlayerDailySnapshot[] {
    const snap1 = makeSnapshot("2026-04-01", [
      {
        titleId: "PPSA00010_00",
        name: "Astro Bot",
        seconds: 3600,
        sessions: 1,
      },
    ]);
    const snap2 = makeSnapshot("2026-04-02", [
      {
        titleId: "PPSA00010_00",
        name: "Astro Bot",
        seconds: 7200,
        sessions: 2,
      },
    ]);
    return [snap1, snap2];
  }

  it("entrega seletivamente conforme filtro de eventos de cada assinatura", async () => {
    const store = new MemoryWebhookStore();
    await store.create(
      makeStoredSub({
        id: "sub-daily",
        kind: "discord",
        discordUrl: `https://discord.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
        events: {
          dailySummary: true,
          platinum: false,
          personalRecord: false,
          cemeteryResurrection: false,
        },
      })
    );
    await store.create(
      makeStoredSub({
        id: "sub-plat-only",
        kind: "discord",
        discordUrl: `https://discord.com/api/webhooks/999999999999999999/${VALID_DISCORD_TOKEN}`,
        events: {
          dailySummary: false,
          platinum: true,
          personalRecord: false,
          cemeteryResurrection: false,
        },
      })
    );

    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      calledUrls.push(String(input));
      return new Response(null, { status: 204 });
    };

    const snapshots = makeCommonDaySnapshots();
    const expectedDate = buildDailyWebhookSummary(snapshots).date;

    const result = await dispatchDailyWebhooks({
      store,
      snapshots,
      siteOrigin: "https://jotinha.example.com",
      fetchImpl: mockFetch,
    });

    assert.equal(result.date, expectedDate);
    assert.equal(result.skippedAlreadyDispatched, false);
    assert.equal(result.totalSubscriptions, 2);
    assert.equal(result.eligible, 1);
    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.equal(calledUrls.length, 1);
    assert.ok(calledUrls[0].includes(VALID_DISCORD_ID));
  });

  it("respeita idempotência por data e permite reenvio com force: true", async () => {
    const store = new MemoryWebhookStore();
    await store.create(
      makeStoredSub({
        id: "sub-1",
        kind: "discord",
        discordUrl: `https://discord.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`,
      })
    );

    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response(null, { status: 204 });
    };

    const snapshots = makeCommonDaySnapshots();

    const first = await dispatchDailyWebhooks({
      store,
      snapshots,
      siteOrigin: "https://jotinha.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(first.skippedAlreadyDispatched, false);
    assert.equal(first.sent, 1);
    assert.equal(fetchCalls, 1);

    const second = await dispatchDailyWebhooks({
      store,
      snapshots,
      siteOrigin: "https://jotinha.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(second.skippedAlreadyDispatched, true);
    assert.equal(second.sent, 0);
    assert.equal(fetchCalls, 1);

    const forced = await dispatchDailyWebhooks({
      store,
      snapshots,
      siteOrigin: "https://jotinha.example.com",
      force: true,
      fetchImpl: mockFetch,
    });
    assert.equal(forced.skippedAlreadyDispatched, false);
    assert.equal(forced.sent, 1);
    assert.equal(fetchCalls, 2);
  });

  it("remove automaticamente destinos mortos quando Discord retorna 404 ou Telegram retorna 403", async () => {
    const store = new MemoryWebhookStore();
    const deadDiscordUrl = `https://discord.com/api/webhooks/${VALID_DISCORD_ID}/${VALID_DISCORD_TOKEN}`;
    const deadTelegramToken = "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef";

    await store.create(
      makeStoredSub({
        id: "dead-discord",
        kind: "discord",
        discordUrl: deadDiscordUrl,
      })
    );
    await store.create(
      makeStoredSub({
        id: "dead-telegram",
        kind: "telegram",
        telegramChatId: "-1001234567890",
        telegramBotToken: deadTelegramToken,
        usesOfficialTelegramBot: false,
      })
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.startsWith("https://discord.com/")) {
        return new Response("Unknown Webhook", { status: 404 });
      }
      if (url.startsWith("https://api.telegram.org/")) {
        return new Response(
          JSON.stringify({
            ok: false,
            error_code: 403,
            description: "Forbidden: bot was blocked by the user",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("unexpected", { status: 500 });
    };

    const result = await dispatchDailyWebhooks({
      store,
      snapshots: makeCommonDaySnapshots(),
      siteOrigin: "https://jotinha.example.com",
      fetchImpl: mockFetch,
    });

    assert.equal(result.eligible, 2);
    assert.equal(result.sent, 0);
    assert.equal(result.failed, 2);
    assert.equal(result.removedPermanent, 2);
    assert.equal(await store.get("dead-discord"), null);
    assert.equal(await store.get("dead-telegram"), null);
    assert.equal(await store.count(), 0);
  });

  it("registra erro sem remover assinatura Telegram oficial quando officialTelegramBotToken está ausente", async () => {
    const store = new MemoryWebhookStore();
    await store.create(
      makeStoredSub({
        id: "official-tg",
        kind: "telegram",
        telegramChatId: "123456789",
        usesOfficialTelegramBot: true,
      })
    );

    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response("", { status: 200 });
    };

    const result = await dispatchDailyWebhooks({
      store,
      snapshots: makeCommonDaySnapshots(),
      siteOrigin: "https://jotinha.example.com",
      officialTelegramBotToken: undefined,
      fetchImpl: mockFetch,
    });

    assert.equal(fetchCalls, 0);
    assert.equal(result.eligible, 1);
    assert.equal(result.sent, 0);
    assert.equal(result.failed, 1);
    assert.equal(result.removedPermanent, 0);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].id, "official-tg");
    assert.ok(result.errors[0].error.includes("TELEGRAM_BOT_TOKEN"));
    assert.notEqual(await store.get("official-tg"), null);
  });
});
