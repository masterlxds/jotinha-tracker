interface TelegramApiResult {
  ok?: boolean;
  description?: string;
  result?: unknown;
}

const BOT_COMMANDS = [
  { command: "start", description: "Boas-vindas e lista de comandos" },
  { command: "inscrever", description: "Ativar alertas diários neste chat" },
  { command: "sair", description: "Cancelar alertas deste chat" },
  { command: "ontem", description: "Ver o último resumo registrado" },
  { command: "id", description: "Exibir o Chat ID para copiar" },
  { command: "ajuda", description: "Mostrar instruções de uso" },
];

async function callTelegramMethod(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<TelegramApiResult> {
  const endpoint = `https://api.telegram.org/bot${botToken}/${method}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });

  const rawText = await res.text();
  let parsed: TelegramApiResult | null = null;
  try {
    parsed = JSON.parse(rawText) as TelegramApiResult;
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed?.ok) {
    const detail = (parsed?.description || rawText || `HTTP ${res.status}`)
      .replaceAll(botToken, "[REDACTED]")
      .slice(0, 240);
    throw new Error(`Falha em ${method}: ${detail}`);
  }

  return parsed;
}

async function main(): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    throw new Error(
      "Variável TELEGRAM_BOT_TOKEN é obrigatória para registrar o webhook."
    );
  }

  const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!rawSiteUrl) {
    throw new Error(
      "Variável NEXT_PUBLIC_SITE_URL é obrigatória (ex.: https://seu-app.vercel.app)."
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawSiteUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL não é uma URL válida.");
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL deve usar HTTPS.");
  }

  const cleanSiteUrl = rawSiteUrl.replace(/\/+$/, "");
  const webhookUrl = `${cleanSiteUrl}/api/telegram/webhook`;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  const setWebhookPayload: Record<string, unknown> = {
    url: webhookUrl,
    allowed_updates: ["message"],
  };
  if (webhookSecret) {
    setWebhookPayload.secret_token = webhookSecret;
  }

  await callTelegramMethod(botToken, "setWebhook", setWebhookPayload);
  console.log(`[Telegram] Webhook configurado com sucesso: ${webhookUrl}`);
  console.log(
    `[Telegram] Secret token: ${webhookSecret ? "ativado" : "não definido (opcional)"}`
  );

  await callTelegramMethod(botToken, "setMyCommands", {
    commands: BOT_COMMANDS,
  });
  console.log(
    `[Telegram] Comandos registrados: ${BOT_COMMANDS.map((c) => `/${c.command}`).join(", ")}`
  );
}

main().catch((error) => {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const safeMessage = token
    ? rawMessage.replaceAll(token, "[REDACTED]")
    : rawMessage;
  console.error("[Telegram Setup] Erro:", safeMessage);
  process.exit(1);
});
