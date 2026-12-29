import path from "node:path";
import {
  FileSnapshotStore,
  loadPlatinumCache,
} from "../../../../src/storage/fileStore.js";
import {
  buildDailyWebhookSummary,
  buildTelegramMessageHtml,
  buildTelegramWelcomeHtml,
  escapeTelegramHtml,
} from "../../../../src/webhooks/payload.js";
import {
  sendTelegramNotification,
  sendTelegramText,
} from "../../../../src/webhooks/sender.js";
import { getConfiguredWebhookStore } from "../../../../src/webhooks/store.js";
import type { StoredWebhookSubscription } from "../../../../src/webhooks/types.js";
import {
  computeTargetHash,
  generateManageToken,
  generateSubscriptionId,
  hashSecret,
  safeTokenEquals,
  sanitizeLabel,
  validateTelegramChatId,
} from "../../../../src/webhooks/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SUBSCRIPTIONS = 200;

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: {
      id?: number | string;
      title?: string;
      first_name?: string;
      username?: string;
    };
    from?: {
      first_name?: string;
      username?: string;
    };
  };
}

function resolveSiteOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(
    /\/+$/,
    ""
  );
  if (configured) {
    return configured;
  }

  const rawHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const host = rawHost?.split(",")[0]?.trim();
  if (host) {
    const isLocal =
      host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const rawProto = request.headers.get("x-forwarded-proto");
    const proto =
      rawProto?.split(",")[0]?.trim() || (isLocal ? "http" : "https");
    return `${proto}://${host}`.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    const withScheme = /^https?:\/\//i.test(vercelProd)
      ? vercelProd
      : `https://${vercelProd}`;
    return withScheme.replace(/\/+$/, "");
  }

  return "https://jotinha-tracker.vercel.app";
}

function extractCommand(text: string): string {
  const firstToken = text.trim().split(/\s+/)[0] ?? "";
  if (!firstToken.startsWith("/")) {
    return "";
  }
  return firstToken.split("@")[0].toLowerCase();
}

export async function POST(request: Request): Promise<Response> {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const providedSecret =
      request.headers.get("x-telegram-bot-api-secret-token")?.trim() ?? "";
    if (!providedSecret || !safeTokenEquals(providedSecret, expectedSecret)) {
      return Response.json({ error: "Não autorizado." }, { status: 401 });
    }
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return Response.json(
      { error: "TELEGRAM_BOT_TOKEN não configurado." },
      { status: 503 }
    );
  }

  let update: TelegramUpdate;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ ok: true }, { status: 200 });
    }
    update = parsed as TelegramUpdate;
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }

  const rawChatId = update.message?.chat?.id;
  const rawText = update.message?.text;
  if (
    (typeof rawChatId !== "number" && typeof rawChatId !== "string") ||
    typeof rawText !== "string" ||
    rawText.trim().length === 0
  ) {
    return Response.json({ ok: true }, { status: 200 });
  }

  const command = extractCommand(rawText);
  if (!command) {
    return Response.json({ ok: true }, { status: 200 });
  }

  const chatId = String(rawChatId).trim();
  const siteOrigin = resolveSiteOrigin(request);

  try {
    if (command === "/start" || command === "/ajuda") {
      const html = [
        "<b>🎮 Jotinha Tracker Bot</b>",
        `Seu Chat ID é: <code>${escapeTelegramHtml(chatId)}</code>`,
        [
          "Comandos disponíveis:",
          "• /inscrever — ativar alertas diários neste chat",
          "• /sair — cancelar os alertas deste chat",
          "• /ontem — receber agora o último resumo registrado",
          "• /id — exibir apenas o Chat ID para copiar",
          "• /ajuda — mostrar esta mensagem",
        ].join("\n"),
      ].join("\n\n");

      const res = await sendTelegramText({
        botToken,
        chatId,
        html,
        buttonUrl: siteOrigin,
      });
      if (!res.ok) {
        console.error("[Telegram /start|/ajuda]", res.error);
      }
      return Response.json({ ok: true }, { status: 200 });
    }

    if (command === "/id") {
      const res = await sendTelegramText({
        botToken,
        chatId,
        html: `<code>${escapeTelegramHtml(chatId)}</code>`,
      });
      if (!res.ok) {
        console.error("[Telegram /id]", res.error);
      }
      return Response.json({ ok: true }, { status: 200 });
    }

    if (command === "/inscrever") {
      const store = getConfiguredWebhookStore();
      if (!store) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "⚠️ O armazenamento de alertas ainda não está configurado neste servidor.",
        });
        if (!res.ok) {
          console.error("[Telegram /inscrever no-store]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      const chatRes = validateTelegramChatId(chatId);
      if (!chatRes.ok) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: `⚠️ ${escapeTelegramHtml(chatRes.error)}`,
        });
        if (!res.ok) {
          console.error("[Telegram /inscrever invalid-chat]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      const targetHash = computeTargetHash("telegram", chatRes.chatId);
      const existingId = await store.findIdByTargetHash(targetHash);
      if (existingId) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "✅ Este chat já está inscrito para receber os alertas do <b>Jotinha Tracker</b>! Use /sair se quiser cancelar.",
          buttonUrl: siteOrigin,
        });
        if (!res.ok) {
          console.error("[Telegram /inscrever already]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      if ((await store.count()) >= MAX_SUBSCRIPTIONS) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "⚠️ O limite máximo de assinaturas foi atingido no momento.",
        });
        if (!res.ok) {
          console.error("[Telegram /inscrever limit]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      const rawLabel =
        update.message?.chat?.title ||
        update.message?.chat?.first_name ||
        update.message?.from?.first_name ||
        "";
      const label = sanitizeLabel(rawLabel) || "Telegram";

      const sub: StoredWebhookSubscription = {
        id: generateSubscriptionId(),
        kind: "telegram",
        label,
        maskedTarget: chatRes.maskedTarget,
        targetHash,
        manageTokenHash: hashSecret(generateManageToken()),
        events: {
          dailySummary: true,
          platinum: true,
          personalRecord: true,
          cemeteryResurrection: true,
        },
        createdAt: new Date().toISOString(),
        telegramChatId: chatRes.chatId,
        usesOfficialTelegramBot: true,
      };

      await store.create(sub);

      const res = await sendTelegramText({
        botToken,
        chatId,
        html: `${buildTelegramWelcomeHtml(label, siteOrigin)}\n\nUse /ontem para ver o último resumo ou /sair para cancelar quando quiser.`,
        buttonUrl: siteOrigin,
      });
      if (!res.ok) {
        console.error("[Telegram /inscrever welcome]", res.error);
      }
      return Response.json({ ok: true }, { status: 200 });
    }

    if (command === "/sair") {
      const store = getConfiguredWebhookStore();
      if (!store) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "⚠️ O armazenamento de alertas ainda não está configurado neste servidor.",
        });
        if (!res.ok) {
          console.error("[Telegram /sair no-store]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      const targetHash = computeTargetHash("telegram", chatId);
      const existingId = await store.findIdByTargetHash(targetHash);
      if (!existingId) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "ℹ️ Este chat não estava inscrito nos alertas. Use /inscrever para ativar.",
        });
        if (!res.ok) {
          console.error("[Telegram /sair not-found]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      await store.remove(existingId);
      const res = await sendTelegramText({
        botToken,
        chatId,
        html: "👋 Inscrição cancelada. Este chat não receberá mais alertas automáticos. Envie /inscrever se quiser voltar.",
      });
      if (!res.ok) {
        console.error("[Telegram /sair removed]", res.error);
      }
      return Response.json({ ok: true }, { status: 200 });
    }

    if (command === "/ontem") {
      const fsStore = new FileSnapshotStore(
        path.join(process.cwd(), "data", "snapshots")
      );
      const player =
        process.env.PSN_ONLINE_ID?.trim() || (await fsStore.listPlayers())[0];
      const snapshots = player ? await fsStore.listSnapshots(player) : [];

      if (!player || snapshots.length === 0) {
        const res = await sendTelegramText({
          botToken,
          chatId,
          html: "⚠️ Ainda não há snapshots disponíveis para gerar o resumo.",
        });
        if (!res.ok) {
          console.error("[Telegram /ontem no-snapshots]", res.error);
        }
        return Response.json({ ok: true }, { status: 200 });
      }

      const platinumCache = await loadPlatinumCache(
        player,
        path.join(process.cwd(), "data", "platinums")
      );
      const summary = buildDailyWebhookSummary(snapshots, platinumCache);
      const captionHtml = buildTelegramMessageHtml(summary, siteOrigin);

      const res = await sendTelegramNotification({
        botToken,
        chatId,
        captionHtml,
        photoUrl: `${siteOrigin}/api/banner/${summary.mood}`,
        buttonUrl: `${siteOrigin}/?date=${encodeURIComponent(summary.date)}`,
      });
      if (!res.ok) {
        console.error("[Telegram /ontem send]", res.error);
      }
      return Response.json({ ok: true }, { status: 200 });
    }
  } catch (error) {
    console.error("[POST /api/telegram/webhook]", error);
  }

  return Response.json({ ok: true }, { status: 200 });
}
