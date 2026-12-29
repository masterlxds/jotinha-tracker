import type { PlatinumCacheFile, PlayerDailySnapshot } from "../storage/types.js";
import {
  buildDailyWebhookSummary,
  buildDiscordEmbedPayload,
  buildTelegramMessageHtml,
  shouldDeliverToSubscription,
} from "./payload.js";
import { sendDiscordWebhook, sendTelegramNotification } from "./sender.js";
import type { WebhookStore } from "./store.js";
import type {
  DispatchResult,
  SendWebhookResult,
  StoredWebhookSubscription,
} from "./types.js";

const MAX_CONCURRENCY = 5;

export interface DispatchDailyWebhooksOptions {
  store: WebhookStore;
  snapshots: PlayerDailySnapshot[];
  platinumCache?: PlatinumCacheFile | null;
  siteOrigin: string;
  officialTelegramBotToken?: string;
  force?: boolean;
  fetchImpl?: typeof fetch;
}

async function deliverToSubscription(
  sub: StoredWebhookSubscription,
  context: {
    discordPayload: unknown;
    telegramHtml: string;
    photoUrl: string;
    buttonUrl: string;
    officialTelegramBotToken?: string;
    fetchImpl: typeof fetch;
  }
): Promise<SendWebhookResult> {
  if (sub.kind === "discord") {
    if (!sub.discordUrl) {
      return { ok: false, error: "URL do webhook do Discord ausente." };
    }
    return sendDiscordWebhook(
      sub.discordUrl,
      context.discordPayload,
      context.fetchImpl
    );
  }

  const botToken = sub.usesOfficialTelegramBot
    ? context.officialTelegramBotToken?.trim()
    : sub.telegramBotToken?.trim();

  if (!botToken) {
    return {
      ok: false,
      error: sub.usesOfficialTelegramBot
        ? "Bot oficial do Telegram não configurado (TELEGRAM_BOT_TOKEN)."
        : "Token do bot do Telegram ausente na assinatura.",
    };
  }

  if (!sub.telegramChatId) {
    return {
      ok: false,
      error: "Chat ID do Telegram ausente na assinatura.",
    };
  }

  return sendTelegramNotification({
    botToken,
    chatId: sub.telegramChatId,
    captionHtml: context.telegramHtml,
    photoUrl: context.photoUrl,
    buttonUrl: context.buttonUrl,
    fetchImpl: context.fetchImpl,
  });
}

export async function dispatchDailyWebhooks(
  options: DispatchDailyWebhooksOptions
): Promise<DispatchResult> {
  const {
    store,
    snapshots,
    platinumCache,
    siteOrigin,
    officialTelegramBotToken,
    force = false,
    fetchImpl = fetch,
  } = options;

  const summary = buildDailyWebhookSummary(snapshots, platinumCache);

  if (!force && (await store.hasDispatchedDate(summary.date))) {
    return {
      date: summary.date,
      skippedAlreadyDispatched: true,
      totalSubscriptions: 0,
      eligible: 0,
      sent: 0,
      failed: 0,
      removedPermanent: 0,
      errors: [],
    };
  }

  const subscriptions = await store.list();
  const eligibleSubs = subscriptions.filter((sub) =>
    shouldDeliverToSubscription(sub.events, summary)
  );

  const cleanOrigin = siteOrigin.trim().replace(/\/+$/, "");
  const discordPayload = buildDiscordEmbedPayload(summary, cleanOrigin);
  const telegramHtml = buildTelegramMessageHtml(summary, cleanOrigin);
  const photoUrl = `${cleanOrigin}/api/banner/${summary.mood}`;
  const buttonUrl = `${cleanOrigin}/?date=${encodeURIComponent(summary.date)}`;

  let sent = 0;
  let failed = 0;
  let removedPermanent = 0;
  const errors: DispatchResult["errors"] = [];

  for (let i = 0; i < eligibleSubs.length; i += MAX_CONCURRENCY) {
    const batch = eligibleSubs.slice(i, i + MAX_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (sub) => ({
        sub,
        result: await deliverToSubscription(sub, {
          discordPayload,
          telegramHtml,
          photoUrl,
          buttonUrl,
          officialTelegramBotToken,
          fetchImpl,
        }),
      }))
    );

    for (const { sub, result } of results) {
      if (result.ok) {
        sent += 1;
        continue;
      }

      failed += 1;
      errors.push({
        id: sub.id,
        kind: sub.kind,
        error: result.error ?? "Falha desconhecida ao enviar notificação.",
      });

      if (result.permanentFailure) {
        const removed = await store.remove(sub.id);
        if (removed) {
          removedPermanent += 1;
        }
      }
    }
  }

  if (!force) {
    await store.markDispatchedDate(summary.date);
  }

  return {
    date: summary.date,
    skippedAlreadyDispatched: false,
    totalSubscriptions: subscriptions.length,
    eligible: eligibleSubs.length,
    sent,
    failed,
    removedPermanent,
    errors,
  };
}
