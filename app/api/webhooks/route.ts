import {
  buildDiscordWelcomePayload,
  buildTelegramWelcomeHtml,
} from "../../../src/webhooks/payload.js";
import {
  sendDiscordWebhook,
  sendTelegramText,
} from "../../../src/webhooks/sender.js";
import { getConfiguredWebhookStore } from "../../../src/webhooks/store.js";
import {
  type StoredWebhookSubscription,
  toPublicSubscription,
} from "../../../src/webhooks/types.js";
import {
  computeTargetHash,
  generateManageToken,
  generateSubscriptionId,
  hashSecret,
  normalizeEvents,
  safeTokenEquals,
  sanitizeLabel,
  validateDiscordWebhookUrl,
  validateTelegramBotToken,
  validateTelegramChatId,
} from "../../../src/webhooks/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SUBSCRIPTIONS = 200;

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
    if (!store) {
      return Response.json(
        {
          error:
            "Armazenamento de alertas (Upstash Redis) ainda não está configurado neste ambiente.",
        },
        { status: 503 }
      );
    }

    const ip = getClientIp(request);
    const allowed = await store.checkRateLimit(`create:${ip}`, 5, 60);
    if (!allowed) {
      return Response.json(
        { error: "Muitas tentativas. Aguarde 1 minuto." },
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

    const label = sanitizeLabel(
      typeof body.label === "string" ? body.label : undefined
    );

    const eventsRes = normalizeEvents(
      body.events as Parameters<typeof normalizeEvents>[0]
    );
    if (!eventsRes.ok) {
      return Response.json({ error: eventsRes.error }, { status: 400 });
    }

    let canonicalTarget = "";
    let maskedTarget = "";
    let discordUrl: string | undefined;
    let telegramChatId: string | undefined;
    let telegramBotToken: string | undefined;
    let usesOfficialTelegramBot: boolean | undefined;
    let activeTelegramToken = "";

    if (kind === "discord") {
      const discordRes = validateDiscordWebhookUrl(
        typeof body.discordUrl === "string" ? body.discordUrl : ""
      );
      if (!discordRes.ok) {
        return Response.json({ error: discordRes.error }, { status: 400 });
      }
      canonicalTarget = discordRes.url;
      maskedTarget = discordRes.maskedTarget;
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
        usesOfficialTelegramBot = false;
        telegramBotToken = tokenRes.botToken;
        activeTelegramToken = tokenRes.botToken;
        canonicalTarget = `${tokenRes.botToken.split(":")[0]}:${chatRes.chatId}`;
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
        usesOfficialTelegramBot = true;
        activeTelegramToken = officialToken;
        canonicalTarget = chatRes.chatId;
      }

      telegramChatId = chatRes.chatId;
      maskedTarget = chatRes.maskedTarget;
    }

    const targetHash = computeTargetHash(kind, canonicalTarget);
    const existingId = await store.findIdByTargetHash(targetHash);
    if (existingId) {
      return Response.json(
        { error: "Este canal já está cadastrado para receber alertas." },
        { status: 409 }
      );
    }

    if ((await store.count()) >= MAX_SUBSCRIPTIONS) {
      return Response.json(
        { error: "Limite máximo de assinaturas atingido." },
        { status: 429 }
      );
    }

    const siteOrigin = resolveSiteOrigin(request);
    const sendRes =
      kind === "discord"
        ? await sendDiscordWebhook(
            discordUrl!,
            buildDiscordWelcomePayload(label, siteOrigin)
          )
        : await sendTelegramText({
            botToken: activeTelegramToken,
            chatId: telegramChatId!,
            html: buildTelegramWelcomeHtml(label, siteOrigin),
            buttonUrl: siteOrigin,
          });

    if (!sendRes.ok) {
      return Response.json(
        {
          error:
            sendRes.error || "Não foi possível enviar a mensagem de confirmação.",
        },
        { status: 400 }
      );
    }

    const id = generateSubscriptionId();
    const manageToken = generateManageToken();
    const sub: StoredWebhookSubscription = {
      id,
      kind,
      label,
      maskedTarget,
      targetHash,
      manageTokenHash: hashSecret(manageToken),
      events: eventsRes.events,
      createdAt: new Date().toISOString(),
      ...(kind === "discord"
        ? { discordUrl }
        : {
            telegramChatId,
            usesOfficialTelegramBot,
            ...(telegramBotToken ? { telegramBotToken } : {}),
          }),
    };

    await store.create(sub);

    return Response.json(
      {
        subscription: toPublicSubscription(sub),
        manageToken,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/webhooks]", error);
    return Response.json(
      { error: "Erro interno ao processar cadastro de alertas." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request): Promise<Response> {
  try {
    const store = getConfiguredWebhookStore();
    if (!store) {
      return Response.json(
        {
          error:
            "Armazenamento de alertas (Upstash Redis) ainda não está configurado neste ambiente.",
        },
        { status: 503 }
      );
    }

    let id = "";
    let manageToken = "";

    const rawBody = await request.text();
    if (rawBody.trim().length > 0) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        return Response.json(
          { error: "Corpo JSON inválido." },
          { status: 400 }
        );
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return Response.json(
          { error: "Corpo da requisição deve ser um objeto JSON." },
          { status: 400 }
        );
      }
      const record = parsed as Record<string, unknown>;
      id = typeof record.id === "string" ? record.id.trim() : "";
      manageToken =
        typeof record.manageToken === "string"
          ? record.manageToken.trim()
          : "";
    } else {
      const url = new URL(request.url);
      id = url.searchParams.get("id")?.trim() ?? "";
      manageToken = url.searchParams.get("token")?.trim() ?? "";
    }

    if (!id || !manageToken) {
      return Response.json(
        { error: "Informe id e manageToken para cancelar a assinatura." },
        { status: 400 }
      );
    }

    const sub = await store.get(id);
    if (!sub) {
      return Response.json(
        { error: "Assinatura não encontrada." },
        { status: 404 }
      );
    }

    if (!safeTokenEquals(sub.manageTokenHash, hashSecret(manageToken))) {
      return Response.json(
        { error: "Token de gerenciamento inválido." },
        { status: 403 }
      );
    }

    await store.remove(id);
    return Response.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/webhooks]", error);
    return Response.json(
      { error: "Erro interno ao remover assinatura." },
      { status: 500 }
    );
  }
}
