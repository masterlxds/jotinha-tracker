import crypto from "node:crypto";
import type { WebhookEventsConfig, WebhookKind } from "./types.js";

export const DISCORD_ALLOWED_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "ptb.discord.com",
  "canary.discord.com",
]);

const DISCORD_PATH_REGEX =
  /^\/api\/webhooks\/(\d{17,22})\/([A-Za-z0-9_-]{30,120})$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?\d{5,20}$/;
const TELEGRAM_BOT_TOKEN_REGEX = /^\d{6,15}:[A-Za-z0-9_-]{30,60}$/;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/g;

export function validateDiscordWebhookUrl(
  raw: string
): { ok: true; url: string; maskedTarget: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "URL do webhook do Discord inválida." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Informe a URL do webhook do Discord." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "URL do webhook do Discord malformada." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "A URL do webhook do Discord deve usar HTTPS." };
  }

  const host = parsed.hostname.toLowerCase();
  if (!DISCORD_ALLOWED_HOSTS.has(host)) {
    return {
      ok: false,
      error: "Host não permitido. Use apenas webhooks oficiais do Discord.",
    };
  }

  if (parsed.port !== "" || parsed.username !== "" || parsed.password !== "") {
    return {
      ok: false,
      error: "A URL do webhook do Discord não pode conter porta ou credenciais.",
    };
  }

  const match = DISCORD_PATH_REGEX.exec(parsed.pathname);
  if (!match) {
    return {
      ok: false,
      error:
        "Formato inválido. Use https://discord.com/api/webhooks/<id>/<token>.",
    };
  }

  const token = match[2];
  const cleanUrl = `https://${host}${parsed.pathname}`;

  return {
    ok: true,
    url: cleanUrl,
    maskedTarget: `Discord · ...${token.slice(-4)}`,
  };
}

export function validateTelegramChatId(
  raw: string
):
  | { ok: true; chatId: string; maskedTarget: string }
  | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Chat ID do Telegram inválido." };
  }
  const trimmed = raw.trim();
  if (!TELEGRAM_CHAT_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: "Chat ID do Telegram inválido. Informe um número de 5 a 20 dígitos.",
    };
  }

  return {
    ok: true,
    chatId: trimmed,
    maskedTarget: `Telegram · Chat ...${trimmed.slice(-4)}`,
  };
}

export function validateTelegramBotToken(
  raw: string
): { ok: true; botToken: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Token do bot do Telegram inválido." };
  }
  const trimmed = raw.trim();
  if (!TELEGRAM_BOT_TOKEN_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: "Formato inválido para o token do bot do Telegram.",
    };
  }

  return {
    ok: true,
    botToken: trimmed,
  };
}

export function sanitizeLabel(raw?: string): string {
  if (typeof raw !== "string") {
    return "";
  }
  return raw
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
}

const EVENT_KEYS: Array<keyof WebhookEventsConfig> = [
  "dailySummary",
  "platinum",
  "personalRecord",
  "cemeteryResurrection",
];

/**
 * Normaliza os eventos selecionados.
 * Quando `raw` é omitido, ativa todos os eventos por padrão.
 * Quando `raw` é fornecido, valida os campos booleanos (chaves omitidas viram `false`)
 * e exige ao menos um evento ativo.
 */
export function normalizeEvents(
  raw?: Partial<WebhookEventsConfig>
): { ok: true; events: WebhookEventsConfig } | { ok: false; error: string } {
  if (raw === undefined) {
    return {
      ok: true,
      events: {
        dailySummary: true,
        platinum: true,
        personalRecord: true,
        cemeteryResurrection: true,
      },
    };
  }

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Configuração de eventos inválida." };
  }

  for (const key of EVENT_KEYS) {
    const value = raw[key];
    if (value !== undefined && typeof value !== "boolean") {
      return {
        ok: false,
        error: `Valor inválido para o evento "${key}". Esperado booleano.`,
      };
    }
  }

  const events: WebhookEventsConfig = {
    dailySummary: raw.dailySummary ?? false,
    platinum: raw.platinum ?? false,
    personalRecord: raw.personalRecord ?? false,
    cemeteryResurrection: raw.cemeteryResurrection ?? false,
  };

  if (
    !events.dailySummary &&
    !events.platinum &&
    !events.personalRecord &&
    !events.cemeteryResurrection
  ) {
    return {
      ok: false,
      error: "Selecione pelo menos um tipo de evento para notificação.",
    };
  }

  return { ok: true, events };
}

export function hashSecret(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function computeTargetHash(
  kind: WebhookKind,
  canonicalTarget: string
): string {
  return hashSecret(`${kind}:${canonicalTarget}`);
}

export function generateManageToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateSubscriptionId(): string {
  return crypto.randomUUID();
}
