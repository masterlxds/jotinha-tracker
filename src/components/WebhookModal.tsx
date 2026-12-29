"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type {
  WebhookEventsConfig,
  WebhookKind,
  WebhookPublicConfig,
} from "../webhooks/types.js";

const LOCAL_STORAGE_KEY = "jotinha-webhooks-v1";

interface LocalSavedWebhook {
  id: string;
  manageToken: string;
  kind: WebhookKind;
  label: string;
  maskedTarget: string;
  events: WebhookEventsConfig;
  createdAt: string;
}

interface StatusFeedback {
  type: "success" | "error" | "info";
  message: string;
}

const DEFAULT_EVENTS: WebhookEventsConfig = {
  dailySummary: true,
  platinum: true,
  personalRecord: true,
  cemeteryResurrection: true,
};

const EVENT_OPTIONS: Array<{
  key: keyof WebhookEventsConfig;
  label: string;
  hint: string;
}> = [
  {
    key: "dailySummary",
    label: "Boletim diário",
    hint: "Resumo do tempo jogado e troféus do dia",
  },
  {
    key: "platinum",
    label: "Nova platina 🏆",
    hint: "Alerta imediato quando sair platina nova",
  },
  {
    key: "personalRecord",
    label: "Recorde pessoal 🚨",
    hint: "Quando bater o recorde diário de horas",
  },
  {
    key: "cemeteryResurrection",
    label: "Ressurreição do Cemitério 🪦",
    hint: "Quando um jogo abandonado voltar à ativa",
  },
];

function readSavedWebhooks(): LocalSavedWebhook[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalSavedWebhook =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as LocalSavedWebhook).id === "string" &&
        typeof (item as LocalSavedWebhook).manageToken === "string" &&
        ((item as LocalSavedWebhook).kind === "discord" ||
          (item as LocalSavedWebhook).kind === "telegram") &&
        typeof (item as LocalSavedWebhook).maskedTarget === "string"
    );
  } catch {
    return [];
  }
}

function writeSavedWebhooks(items: LocalSavedWebhook[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // localStorage pode estar indisponível em navegação privada restrita.
  }
}

function formatSavedDate(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function parseManageCode(raw: string): { id: string; manageToken: string } | null {
  const trimmed = raw.trim();
  const sep = trimmed.indexOf(":");
  if (sep <= 0 || sep >= trimmed.length - 1) return null;
  const id = trimmed.slice(0, sep).trim();
  const manageToken = trimmed.slice(sep + 1).trim();
  if (!id || !manageToken) return null;
  return { id, manageToken };
}

export default function WebhookModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const customBotTouchedRef = useRef(false);

  const discordPanelId = useId();
  const telegramPanelId = useId();
  const discordTabId = useId();
  const telegramTabId = useId();

  const [activeTab, setActiveTab] = useState<WebhookKind>("discord");
  const [config, setConfig] = useState<WebhookPublicConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);

  const [discordUrl, setDiscordUrl] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [useCustomTelegramBot, setUseCustomTelegramBot] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [label, setLabel] = useState("");
  const [events, setEvents] = useState<WebhookEventsConfig>({ ...DEFAULT_EVENTS });

  const [submittingAction, setSubmittingAction] = useState<
    "test" | "save" | "remove-code" | null
  >(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [status, setStatus] = useState<StatusFeedback | null>(null);
  const [savedCodeBanner, setSavedCodeBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [savedWebhooks, setSavedWebhooks] = useState<LocalSavedWebhook[]>([]);
  const [externalRemoveCode, setExternalRemoveCode] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    setSavedWebhooks(readSavedWebhooks());
    let cancelled = false;
    setConfigLoading(true);

    fetch("/api/webhooks/config", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as WebhookPublicConfig;
      })
      .then((data) => {
        if (cancelled) return;
        setConfig(data);
        if (!customBotTouchedRef.current) {
          setUseCustomTelegramBot(!data.telegramOfficialBotConfigured);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setConfig((prev) =>
          prev ?? {
            storageConfigured: false,
            telegramOfficialBotConfigured: false,
            telegramBotUsername: null,
          }
        );
        if (!customBotTouchedRef.current) {
          setUseCustomTelegramBot(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setConfigLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const toggleEvent = (key: keyof WebhookEventsConfig) => {
    setEvents((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const buildPayload = (includeEvents: boolean) => {
    const trimmedLabel = label.trim();
    if (activeTab === "discord") {
      return {
        kind: "discord" as const,
        discordUrl: discordUrl.trim(),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
        ...(includeEvents ? { events } : {}),
      };
    }

    return {
      kind: "telegram" as const,
      telegramChatId: telegramChatId.trim(),
      ...(useCustomTelegramBot && telegramBotToken.trim()
        ? { telegramBotToken: telegramBotToken.trim() }
        : {}),
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
      ...(includeEvents ? { events } : {}),
    };
  };

  const validateClientForm = (requireEventSelection: boolean): string | null => {
    if (activeTab === "discord") {
      if (!discordUrl.trim()) {
        return "Informe a URL do webhook do Discord.";
      }
    } else {
      if (!telegramChatId.trim()) {
        return "Informe o Chat ID do Telegram.";
      }
      if (useCustomTelegramBot && !telegramBotToken.trim()) {
        return "Informe o Bot Token do Telegram ou desmarque o bot próprio.";
      }
    }

    if (
      requireEventSelection &&
      !events.dailySummary &&
      !events.platinum &&
      !events.personalRecord &&
      !events.cemeteryResurrection
    ) {
      return "Selecione pelo menos um evento para receber alertas.";
    }

    return null;
  };

  const handleTest = async () => {
    const validationError = validateClientForm(false);
    if (validationError) {
      setStatus({ type: "error", message: validationError });
      return;
    }

    setSubmittingAction("test");
    setStatus(null);

    try {
      const res = await fetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(true)),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        setStatus({
          type: "error",
          message:
            data.error ||
            data.message ||
            "Não foi possível enviar o alerta de teste.",
        });
        return;
      }

      setStatus({
        type: "success",
        message:
          data.message ||
          "Teste enviado! Confira seu Discord ou Telegram agora.",
      });
    } catch {
      setStatus({
        type: "error",
        message: "Erro de rede ao tentar enviar o alerta de teste.",
      });
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!config?.storageConfigured) {
      setStatus({
        type: "error",
        message:
          "Para salvar alertas diários, configure o Upstash Redis na Vercel (o botão de teste já funciona!).",
      });
      return;
    }

    const validationError = validateClientForm(true);
    if (validationError) {
      setStatus({ type: "error", message: validationError });
      return;
    }

    setSubmittingAction("save");
    setStatus(null);
    setSavedCodeBanner(null);

    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(true)),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        manageToken?: string;
        subscription?: {
          id?: string;
          kind?: WebhookKind;
          label?: string;
          maskedTarget?: string;
          events?: WebhookEventsConfig;
          createdAt?: string;
        };
        id?: string;
        kind?: WebhookKind;
        label?: string;
        maskedTarget?: string;
        events?: WebhookEventsConfig;
        createdAt?: string;
      };

      if (!res.ok) {
        setStatus({
          type: "error",
          message:
            data.error ||
            data.message ||
            "Não foi possível salvar o alerta diário.",
        });
        return;
      }

      const sub = data.subscription ?? data;
      const savedId = sub.id ?? "";
      const manageToken = data.manageToken ?? "";

      if (savedId && manageToken) {
        const entry: LocalSavedWebhook = {
          id: savedId,
          manageToken,
          kind: sub.kind ?? activeTab,
          label: sub.label ?? label.trim(),
          maskedTarget: sub.maskedTarget ?? "",
          events: sub.events ?? { ...events },
          createdAt: sub.createdAt ?? new Date().toISOString(),
        };

        const nextList = [
          entry,
          ...savedWebhooks.filter((item) => item.id !== entry.id),
        ];
        setSavedWebhooks(nextList);
        writeSavedWebhooks(nextList);
        setSavedCodeBanner(`${savedId}:${manageToken}`);
        setCopiedCode(false);
      }

      // Nunca persistir segredos no navegador; limpa inputs sensíveis após salvar.
      setDiscordUrl("");
      setTelegramBotToken("");
      setLabel("");

      setStatus({
        type: "success",
        message:
          "Alerta diário salvo! Guarde o código de gerenciamento abaixo caso queira removê-lo de outro dispositivo.",
      });
    } catch {
      setStatus({
        type: "error",
        message: "Erro de rede ao salvar o alerta diário.",
      });
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleCopyManageCode = async () => {
    if (!savedCodeBanner) return;
    const markCopied = () => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    };
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(savedCodeBanner);
        markCopied();
      } else {
        window.prompt("Copie o código de gerenciamento:", savedCodeBanner);
      }
    } catch {
      window.prompt("Copie o código de gerenciamento:", savedCodeBanner);
    }
  };

  const removeSubscription = async (
    id: string,
    manageToken: string,
    source: "local" | "code"
  ) => {
    if (source === "local") {
      setRemovingId(id);
    } else {
      setSubmittingAction("remove-code");
    }
    setStatus(null);

    try {
      const res = await fetch("/api/webhooks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, manageToken }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };

      if (res.ok || res.status === 404) {
        const nextList = savedWebhooks.filter((item) => item.id !== id);
        setSavedWebhooks(nextList);
        writeSavedWebhooks(nextList);
        if (savedCodeBanner?.startsWith(`${id}:`)) {
          setSavedCodeBanner(null);
        }
        if (source === "code") {
          setExternalRemoveCode("");
        }
        setStatus({
          type: "success",
          message:
            res.status === 404
              ? "Alerta não encontrado no servidor e removido da lista local."
              : "Alerta removido com sucesso.",
        });
        return;
      }

      setStatus({
        type: "error",
        message:
          data.error ||
          data.message ||
          "Não foi possível remover o alerta. Confira o código e tente novamente.",
      });
    } catch {
      setStatus({
        type: "error",
        message: "Erro de rede ao tentar remover o alerta.",
      });
    } finally {
      setRemovingId(null);
      if (source === "code") {
        setSubmittingAction(null);
      }
    }
  };

  const handleRemoveByCode = async () => {
    const parsed = parseManageCode(externalRemoveCode);
    if (!parsed) {
      setStatus({
        type: "error",
        message: "Cole um código válido no formato id:token.",
      });
      return;
    }
    await removeSubscription(parsed.id, parsed.manageToken, "code");
  };

  const storageConfigured = config?.storageConfigured === true;
  const officialBotConfigured = config?.telegramOfficialBotConfigured === true;
  const officialBotUsername = config?.telegramBotUsername?.replace(/^@/, "") ?? null;

  return (
    <dialog
      ref={dialogRef}
      className="webhook-modal"
      aria-labelledby="webhook-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="webhook-modal-content">
        <div className="deco-stripes" aria-hidden="true">
          <span className="s-cyan" />
          <span className="s-purple" />
          <span className="s-pink" />
          <span className="s-gold" />
        </div>

        <div className="webhook-modal-head">
          <div>
            <span className="webhook-kicker mono">CENTRAL DE ALERTAS · PSN</span>
            <h2 id="webhook-modal-title">🔔 Alertas no Discord &amp; Telegram</h2>
            <p className="webhook-subtitle">
              Receba o boletim diário do Jotinha, novas platinas, recordes e ressurreições do cemitério.
            </p>
          </div>
          <button
            type="button"
            className="webhook-modal-x"
            aria-label="Fechar"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* Abas Discord / Telegram */}
        <div className="webhook-tabs" role="tablist" aria-label="Plataforma de destino">
          <button
            type="button"
            id={discordTabId}
            role="tab"
            aria-selected={activeTab === "discord"}
            aria-controls={discordPanelId}
            className={`webhook-tab${activeTab === "discord" ? " is-active" : ""}`}
            onClick={() => {
              setActiveTab("discord");
              setStatus(null);
            }}
          >
            💬 Discord
          </button>
          <button
            type="button"
            id={telegramTabId}
            role="tab"
            aria-selected={activeTab === "telegram"}
            aria-controls={telegramPanelId}
            className={`webhook-tab${activeTab === "telegram" ? " is-active" : ""}`}
            onClick={() => {
              setActiveTab("telegram");
              setStatus(null);
            }}
          >
            ✈️ Telegram
          </button>
        </div>

        <form className="webhook-form" onSubmit={handleSave} noValidate>
          {activeTab === "discord" ? (
            <div
              id={discordPanelId}
              role="tabpanel"
              aria-labelledby={discordTabId}
              className="webhook-tabpanel"
            >
              <label className="webhook-field">
                <span className="webhook-field-label">URL do Webhook do Discord</span>
                <input
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  placeholder="https://discord.com/api/webhooks/..."
                  value={discordUrl}
                  onChange={(e) => setDiscordUrl(e.target.value)}
                />
              </label>

              <details className="webhook-details">
                <summary>Como pegar a URL do Webhook em 3 passos</summary>
                <ol className="webhook-steps">
                  <li>
                    No seu servidor do Discord, abra as <strong>Configurações do Canal</strong> desejado e entre em <strong>Integrações</strong>.
                  </li>
                  <li>
                    Clique em <strong>Webhooks</strong> e depois em <strong>Novo Webhook</strong> (ou selecione um existente).
                  </li>
                  <li>
                    Clique em <strong>Copiar URL do Webhook</strong> e cole no campo acima.
                  </li>
                </ol>
              </details>

              <label className="webhook-field">
                <span className="webhook-field-label">
                  Rótulo <span className="webhook-optional">(opcional)</span>
                </span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Ex.: Grupo da Firma"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <div
              id={telegramPanelId}
              role="tabpanel"
              aria-labelledby={telegramTabId}
              className="webhook-tabpanel"
            >
              <div className="webhook-bot-box">
                {officialBotConfigured ? (
                  <>
                    <div className="webhook-bot-head">
                      <strong>🤖 Bot Oficial do Jotinha Tracker</strong>
                      {officialBotUsername ? (
                        <a
                          href={`https://t.me/${officialBotUsername}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="webhook-bot-link mono"
                        >
                          https://t.me/{officialBotUsername} ↗
                        </a>
                      ) : null}
                    </div>
                    <p className="webhook-bot-text">
                      Envie uma mensagem para o bot (ou adicione-o ao grupo) e use os comandos para descobrir seu Chat ID ou se inscrever:
                    </p>
                    <div className="webhook-bot-cmds">
                      <code className="webhook-cmd-chip mono">/start</code>
                      <code className="webhook-cmd-chip mono">/id</code>
                      <code className="webhook-cmd-chip mono">/inscrever</code>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="webhook-bot-head">
                      <strong>🤖 Bot próprio do Telegram</strong>
                    </div>
                    <p className="webhook-bot-text">
                      O Bot Oficial não está configurado neste servidor. Crie um bot no{" "}
                      <span className="mono">@BotFather</span>, informe seu Chat ID e cole o Bot Token abaixo.
                    </p>
                  </>
                )}
              </div>

              <label className="webhook-field">
                <span className="webhook-field-label">Chat ID</span>
                <input
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  placeholder="Ex.: -1001234567890 ou 123456789"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                />
              </label>

              <label className="webhook-toggle-row">
                <input
                  type="checkbox"
                  checked={useCustomTelegramBot}
                  onChange={(e) => {
                    customBotTouchedRef.current = true;
                    setUseCustomTelegramBot(e.target.checked);
                  }}
                />
                <span>Usar meu próprio Bot Token</span>
              </label>

              {useCustomTelegramBot ? (
                <label className="webhook-field">
                  <span className="webhook-field-label">Bot Token</span>
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="123456789:AAH..."
                    value={telegramBotToken}
                    onChange={(e) => setTelegramBotToken(e.target.value)}
                  />
                </label>
              ) : null}

              <label className="webhook-field">
                <span className="webhook-field-label">
                  Rótulo <span className="webhook-optional">(opcional)</span>
                </span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Ex.: Grupo da Firma"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
            </div>
          )}

          {/* Eventos */}
          <fieldset className="webhook-events-fieldset">
            <legend className="webhook-field-label">Eventos incluídos</legend>
            <div className="webhook-events-grid">
              {EVENT_OPTIONS.map((opt) => (
                <label key={opt.key} className="webhook-event-card">
                  <input
                    type="checkbox"
                    checked={events[opt.key]}
                    onChange={() => toggleEvent(opt.key)}
                  />
                  <span className="webhook-event-copy">
                    <span className="webhook-event-title">{opt.label}</span>
                    <span className="webhook-event-hint">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {!configLoading && config && !config.storageConfigured ? (
            <div className="webhook-storage-warning">
              Para salvar alertas diários, configure o Upstash Redis na Vercel (o botão de teste já funciona!).
            </div>
          ) : null}

          <div className="webhook-actions">
            <button
              type="button"
              className="webhook-test-btn"
              disabled={submittingAction !== null}
              onClick={handleTest}
            >
              {submittingAction === "test"
                ? "Enviando teste..."
                : "🧪 Enviar teste agora"}
            </button>
            <button
              type="submit"
              className="webhook-save-btn"
              disabled={
                submittingAction !== null || configLoading || !storageConfigured
              }
            >
              {submittingAction === "save"
                ? "Salvando..."
                : "💾 Salvar alerta diário"}
            </button>
          </div>
        </form>

        <div
          className={`webhook-status${status ? ` is-${status.type}` : ""}`}
          role="status"
          aria-live="polite"
        >
          {status ? status.message : null}
        </div>

        {savedCodeBanner ? (
          <div className="webhook-manage-banner">
            <div className="webhook-manage-copy">
              <strong>Código de gerenciamento (salve para remover de outro dispositivo):</strong>
              <code className="webhook-manage-code mono">{savedCodeBanner}</code>
            </div>
            <button
              type="button"
              className="webhook-copy-btn"
              onClick={handleCopyManageCode}
            >
              {copiedCode ? "✅ Copiado!" : "📋 Copiar código"}
            </button>
          </div>
        ) : null}

        {/* Alertas salvos neste navegador */}
        <section className="webhook-saved-section" aria-label="Alertas salvos neste navegador">
          <div className="webhook-saved-head">
            <h3>Alertas salvos neste navegador</h3>
            <span className="webhook-saved-count mono">{savedWebhooks.length}</span>
          </div>

          {savedWebhooks.length === 0 ? (
            <p className="webhook-saved-empty">
              Nenhum alerta salvo neste navegador ainda.
            </p>
          ) : (
            <ul className="webhook-saved-list">
              {savedWebhooks.map((item) => {
                const activeEventCount = EVENT_OPTIONS.filter(
                  (opt) => item.events?.[opt.key]
                ).length;
                return (
                  <li key={item.id} className="webhook-saved-card">
                    <div className="webhook-saved-info">
                      <div className="webhook-saved-title-row">
                        <span
                          className={`webhook-kind-badge is-${item.kind}`}
                        >
                          {item.kind === "discord" ? "💬 Discord" : "✈️ Telegram"}
                        </span>
                        <strong className="webhook-saved-label">
                          {item.label || item.maskedTarget}
                        </strong>
                      </div>
                      <div className="webhook-saved-meta mono">
                        <span>{item.maskedTarget}</span>
                        <span>· {activeEventCount}/4 eventos</span>
                        <span>· {formatSavedDate(item.createdAt)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="webhook-remove-btn"
                      disabled={removingId === item.id || submittingAction !== null}
                      onClick={() =>
                        removeSubscription(item.id, item.manageToken, "local")
                      }
                    >
                      {removingId === item.id ? "Removendo..." : "🗑️ Remover"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <details className="webhook-details webhook-external-remove">
            <summary>Remover alerta de outro dispositivo</summary>
            <div className="webhook-external-body">
              <p className="webhook-external-hint">
                Cole o código de gerenciamento (<span className="mono">id:token</span>) exibido ao criar o alerta.
              </p>
              <div className="webhook-external-row">
                <input
                  type="text"
                  autoComplete="off"
                  aria-label="Código de gerenciamento id:token"
                  placeholder="id:token"
                  value={externalRemoveCode}
                  onChange={(e) => setExternalRemoveCode(e.target.value)}
                />
                <button
                  type="button"
                  className="webhook-remove-btn"
                  disabled={submittingAction !== null || !externalRemoveCode.trim()}
                  onClick={handleRemoveByCode}
                >
                  {submittingAction === "remove-code" ? "Removendo..." : "Remover"}
                </button>
              </div>
            </div>
          </details>
        </section>
      </div>
    </dialog>
  );
}
