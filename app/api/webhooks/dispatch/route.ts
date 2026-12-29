import path from "node:path";
import {
  FileSnapshotStore,
  loadPlatinumCache,
} from "../../../../src/storage/fileStore.js";
import { dispatchDailyWebhooks } from "../../../../src/webhooks/dispatcher.js";
import { getConfiguredWebhookStore } from "../../../../src/webhooks/store.js";
import { safeTokenEquals } from "../../../../src/webhooks/validation.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function extractBearerToken(headerValue: string | null): string {
  if (!headerValue) return "";
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match ? match[1].trim() : "";
}

export async function POST(request: Request): Promise<Response> {
  try {
    const expectedSecret = process.env.WEBHOOK_DISPATCH_SECRET?.trim();
    if (!expectedSecret) {
      return Response.json(
        { error: "WEBHOOK_DISPATCH_SECRET não está configurado neste ambiente." },
        { status: 503 }
      );
    }

    const providedToken = extractBearerToken(
      request.headers.get("authorization")
    );
    if (!providedToken || !safeTokenEquals(providedToken, expectedSecret)) {
      return Response.json({ error: "Não autorizado." }, { status: 401 });
    }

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

    let force = false;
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
      force = Boolean((parsed as Record<string, unknown>).force);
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
        { error: "Nenhum snapshot encontrado para disparar alertas." },
        { status: 404 }
      );
    }

    const platinumCache = await loadPlatinumCache(
      player,
      path.join(process.cwd(), "data", "platinums")
    );
    const siteOrigin = resolveSiteOrigin(request);

    const result = await dispatchDailyWebhooks({
      store,
      snapshots,
      platinumCache,
      siteOrigin,
      officialTelegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim(),
      force,
    });

    return Response.json(result, { status: 200 });
  } catch (error) {
    console.error("[POST /api/webhooks/dispatch]", error);
    return Response.json(
      { error: "Erro interno ao disparar webhooks." },
      { status: 500 }
    );
  }
}
