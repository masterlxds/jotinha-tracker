import { isPublicHttpsUrl } from "./payload.js";
import type { SendWebhookResult } from "./types.js";

const REQUEST_TIMEOUT_MS = 10_000;

const TELEGRAM_PERMANENT_ERROR_PATTERNS = [
  "chat not found",
  "bot was blocked",
  "user is deactivated",
  "group chat was upgraded",
  "have no rights",
];

function isTelegramPermanentFailure(
  status: number,
  description: string
): boolean {
  if (status === 403) {
    return true;
  }
  if (status === 400) {
    const lower = description.toLowerCase();
    return TELEGRAM_PERMANENT_ERROR_PATTERNS.some((pattern) =>
      lower.includes(pattern)
    );
  }
  return false;
}

function buildTelegramReplyMarkup(
  buttonUrl?: string
): { inline_keyboard: Array<Array<{ text: string; url: string }>> } | undefined {
  if (!buttonUrl || !isPublicHttpsUrl(buttonUrl)) {
    return undefined;
  }
  return {
    inline_keyboard: [[{ text: "Abrir Jotinha Tracker", url: buttonUrl }]],
  };
}

interface TelegramApiResponse {
  ok?: boolean;
  description?: string;
  error_code?: number;
}

async function callTelegramApi(
  botToken: string,
  method: "sendPhoto" | "sendMessage",
  body: Record<string, unknown>,
  fetchImpl: typeof fetch
): Promise<SendWebhookResult> {
  try {
    const endpoint = `https://api.telegram.org/bot${botToken}/${method}`;
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const rawText = await res.text().catch(() => "");
    let parsed: TelegramApiResponse | null = null;
    try {
      parsed = JSON.parse(rawText) as TelegramApiResponse;
    } catch {
      parsed = null;
    }

    if (res.ok && parsed?.ok !== false) {
      return { ok: true, status: res.status };
    }

    const status =
      typeof parsed?.error_code === "number" ? parsed.error_code : res.status;
    const rawDescription =
      parsed?.description || rawText.slice(0, 200) || `HTTP ${status}`;
    const safeDescription = rawDescription.replaceAll(botToken, "[REDACTED]");
    const permanentFailure =
      isTelegramPermanentFailure(status, safeDescription) ||
      isTelegramPermanentFailure(res.status, safeDescription);

    return {
      ok: false,
      status,
      error: `Telegram ${method} HTTP ${status}: ${safeDescription}`,
      ...(permanentFailure ? { permanentFailure: true } : {}),
    };
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: rawMessage.replaceAll(botToken, "[REDACTED]"),
    };
  }
}

export async function sendDiscordWebhook(
  url: string,
  payload: unknown,
  fetchImpl: typeof fetch = fetch
): Promise<SendWebhookResult> {
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.ok) {
      return { ok: true, status: res.status };
    }

    const rawText = await res.text().catch(() => "");
    const snippet = rawText.trim().slice(0, 200);
    const permanentFailure = res.status === 401 || res.status === 404;

    return {
      ok: false,
      status: res.status,
      error: snippet
        ? `Discord HTTP ${res.status}: ${snippet}`
        : `Discord HTTP ${res.status}`,
      ...(permanentFailure ? { permanentFailure: true } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface SendTelegramTextOptions {
  botToken: string;
  chatId: string;
  html: string;
  buttonUrl?: string;
  fetchImpl?: typeof fetch;
}

export async function sendTelegramText(
  options: SendTelegramTextOptions
): Promise<SendWebhookResult> {
  const { botToken, chatId, html, buttonUrl, fetchImpl = fetch } = options;
  const replyMarkup = buildTelegramReplyMarkup(buttonUrl);

  const body: Record<string, unknown> = {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    body.reply_markup = replyMarkup;
  }

  return callTelegramApi(botToken, "sendMessage", body, fetchImpl);
}

export interface SendTelegramNotificationOptions {
  botToken: string;
  chatId: string;
  captionHtml: string;
  photoUrl?: string;
  buttonUrl?: string;
  fetchImpl?: typeof fetch;
}

export async function sendTelegramNotification(
  options: SendTelegramNotificationOptions
): Promise<SendWebhookResult> {
  const {
    botToken,
    chatId,
    captionHtml,
    photoUrl,
    buttonUrl,
    fetchImpl = fetch,
  } = options;

  if (photoUrl && isPublicHttpsUrl(photoUrl)) {
    const replyMarkup = buildTelegramReplyMarkup(buttonUrl);
    const body: Record<string, unknown> = {
      chat_id: chatId,
      photo: photoUrl,
      caption: captionHtml,
      parse_mode: "HTML",
    };
    if (replyMarkup) {
      body.reply_markup = replyMarkup;
    }

    const photoResult = await callTelegramApi(
      botToken,
      "sendPhoto",
      body,
      fetchImpl
    );
    if (photoResult.ok || photoResult.permanentFailure) {
      return photoResult;
    }
  }

  return sendTelegramText({
    botToken,
    chatId,
    html: captionHtml,
    buttonUrl,
    fetchImpl,
  });
}
