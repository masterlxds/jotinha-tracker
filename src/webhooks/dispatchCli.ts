import { FileSnapshotStore, loadPlatinumCache } from "../storage/fileStore.js";
import { dispatchDailyWebhooks } from "./dispatcher.js";
import { getConfiguredWebhookStore } from "./store.js";

const DEFAULT_SITE_ORIGIN = "https://jotinha-tracker.vercel.app";

function resolveSiteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    const withScheme = /^https?:\/\//i.test(vercelProd)
      ? vercelProd
      : `https://${vercelProd}`;
    return withScheme.replace(/\/+$/, "");
  }

  return DEFAULT_SITE_ORIGIN;
}

function isForceFlagSet(argv: string[]): boolean {
  if (argv.includes("--force")) {
    return true;
  }
  const envForce = process.env.WEBHOOK_DISPATCH_FORCE?.trim().toLowerCase();
  return envForce === "1" || envForce === "true" || envForce === "yes";
}

async function main(): Promise<void> {
  const store = getConfiguredWebhookStore();
  if (!store) {
    console.log(
      "[Webhooks] Storage Redis não configurado (defina UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN ou KV_REST_API_URL/KV_REST_API_TOKEN). Disparo ignorado."
    );
    return;
  }

  const snapshotStore = new FileSnapshotStore();
  let player = process.env.PSN_ONLINE_ID?.trim();
  if (!player) {
    const players = await snapshotStore.listPlayers();
    player = players[0];
  }

  if (!player) {
    console.log(
      "[Webhooks] Nenhum jogador encontrado em data/snapshots/. Disparo ignorado."
    );
    return;
  }

  const snapshots = await snapshotStore.listSnapshots(player);
  if (snapshots.length === 0) {
    console.log(
      `[Webhooks] Nenhum snapshot encontrado para "${player}". Disparo ignorado.`
    );
    return;
  }

  const platinumCache = await loadPlatinumCache(player);
  const siteOrigin = resolveSiteOrigin();
  const force = isForceFlagSet(process.argv.slice(2));
  const officialTelegramBotToken =
    process.env.TELEGRAM_BOT_TOKEN?.trim() || undefined;

  const result = await dispatchDailyWebhooks({
    store,
    snapshots,
    platinumCache,
    siteOrigin,
    officialTelegramBotToken,
    force,
  });

  console.log("[Webhooks] Resumo do disparo:", JSON.stringify(result));
}

main().catch((error) => {
  console.error(
    "[Webhooks] Erro ao disparar notificações:",
    error instanceof Error ? error.message : error
  );
  process.exit(1);
});
