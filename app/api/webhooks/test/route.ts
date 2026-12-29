import path from "node:path";
import {
  FileSnapshotStore,
  loadPlatinumCache,
} from "../../../../src/storage/fileStore.js";
import {
  buildDailyWebhookSummary,
  buildDiscordEmbedPayload,
  buildTelegramMessageHtml,
} from "../../../../src/webhooks/payload.js";
import {
  sendDiscordWebhook,
  sendTelegramNotification,
} from "../../../../src/webhooks/sender.js";
import {
  checkMemoryRateLimit,
  getConfiguredWebhookStore,
} from "../../../../src/webhooks/store.js";
import {
  validateDiscordWebhookUrl,
  validateTelegramBotToken,
  validateTelegramChatId,
} from "../../../../src/webhooks/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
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

export async function POST(request: Request): Promise<Response> {
  try {
    const store = getConfiguredWebhookStore();
    const ip = getClientIp(request);
    const allowed = store
      ? await store.checkRateLimit(`test:${ip}`, 5, 60)
      : checkMemoryRateLimit(`test:${ip}`, 5, 60);

    if (!allowed) {
      return Response.json(
        { error: "Muitas tentativas de teste. Aguarde 1 minuto." },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return Response.json(
          { error: "Corpo da requisição deve ser um objeto JSON." },
          { status: 400 }
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return Response.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    const kind = body.kind;
    if (kind !== "discord" && kind !== "telegram") {
      return Response.json(
        { error: 'Tipo de webhook inválido. Use "discord" ou "telegram".' },
        { status: 400 }
      );
    }

    let discordUrl = "";
    let telegramChatId = "";
    let telegramBotToken = "";

    if (kind === "discord") {
      const discordRes = validateDiscordWebhookUrl(
        typeof body.discordUrl === "string" ? body.discordUrl : ""
      );
      if (!discordRes.ok) {
        return Response.json({ error: discordRes.error }, { status: 400 });
      }
      discordUrl = discordRes.url;
    } else {
      const chatRes = validateTelegramChatId(
        typeof body.telegramChatId === "string" ? body.telegramChatId : ""
      );
      if (!chatRes.ok) {
        return Response.json({ error: chatRes.error }, { status: 400 });
      }

      if (
        body.telegramBotToken !== undefined &&
        typeof body.telegramBotToken !== "string"
      ) {
        return Response.json(
          { error: "Token do bot do Telegram inválido." },
          { status: 400 }
        );
      }

      const providedToken =
        typeof body.telegramBotToken === "string"
          ? body.telegramBotToken.trim()
          : "";

      if (providedToken.length > 0) {
        const tokenRes = validateTelegramBotToken(providedToken);
        if (!tokenRes.ok) {
          return Response.json({ error: tokenRes.error }, { status: 400 });
        }
        telegramBotToken = tokenRes.botToken;
      } else {
        const officialToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
        if (!officialToken) {
          return Response.json(
            {
              error:
                "O bot oficial do Telegram não está configurado neste ambiente. Informe o seu próprio Bot Token ou configure TELEGRAM_BOT_TOKEN.",
            },
            { status: 400 }
          );
        }
        telegramBotToken = officialToken;
      }

      telegramChatId = chatRes.chatId;
    }

    const fsStore = new FileSnapshotStore(
      path.join(process.cwd(), "data", "snapshots")
    );
    const player =
      process.env.PSN_ONLINE_ID?.trim() || (await fsStore.listPlayers())[0];
    if (!player) {
      return Response.json(
        { error: "Nenhum jogador encontrado em data/snapshots." },
        { status: 404 }
      );
    }

    const snapshots = await fsStore.listSnapshots(player);
    if (snapshots.length === 0) {
      return Response.json(
        { error: "Nenhum snapshot disponível para enviar o teste." },
        { status: 404 }
      );
    }

    const platinumCache = await loadPlatinumCache(
      player,
      path.join(process.cwd(), "data", "platinums")
    );
    const summary = buildDailyWebhookSummary(snapshots, platinumCache);
    const siteOrigin = resolveSiteOrigin(request);

    const res =
      kind === "discord"
        ? await sendDiscordWebhook(
            discordUrl,
            buildDiscordEmbedPayload(summary, siteOrigin, { isTest: true })
          )
        : await sendTelegramNotification({
            botToken: telegramBotToken,
            chatId: telegramChatId,
            captionHtml: buildTelegramMessageHtml(summary, siteOrigin, {
              isTest: true,
            }),
            photoUrl: `${siteOrigin}/api/banner/${summary.mood}`,
            buttonUrl: `${siteOrigin}/?date=${summary.date}`,
          });

    if (!res.ok) {
      return Response.json(
        { error: res.error || "Falha ao enviar teste." },
        { status: 400 }
      );
    }

    return Response.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("[POST /api/webhooks/test]", error);
    return Response.json(
      { error: "Erro interno ao enviar notificação de teste." },
      { status: 500 }
    );
  }
}
