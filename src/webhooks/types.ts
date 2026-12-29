import type { MoodKey, MoodLabel } from "../dashboard/dashboardShared.js";

export type WebhookKind = "discord" | "telegram";

export interface WebhookEventsConfig {
  dailySummary: boolean;
  platinum: boolean;
  personalRecord: boolean;
  cemeteryResurrection: boolean;
}

export interface StoredWebhookSubscription {
  id: string;
  kind: WebhookKind;
  label: string;
  maskedTarget: string;
  targetHash: string;
  manageTokenHash: string;
  events: WebhookEventsConfig;
  createdAt: string;
  discordUrl?: string;
  telegramChatId?: string;
  telegramBotToken?: string;
  usesOfficialTelegramBot?: boolean;
}

export interface PublicWebhookSubscription {
  id: string;
  kind: WebhookKind;
  label: string;
  maskedTarget: string;
  events: WebhookEventsConfig;
  usesOfficialTelegramBot?: boolean;
  createdAt: string;
}

export function toPublicSubscription(
  sub: StoredWebhookSubscription
): PublicWebhookSubscription {
  const result: PublicWebhookSubscription = {
    id: sub.id,
    kind: sub.kind,
    label: sub.label,
    maskedTarget: sub.maskedTarget,
    events: { ...sub.events },
    createdAt: sub.createdAt,
  };

  if (sub.usesOfficialTelegramBot !== undefined) {
    result.usesOfficialTelegramBot = sub.usesOfficialTelegramBot;
  }

  return result;
}

export interface ResurrectedGame {
  npCommunicationId: string;
  name: string;
  platform: string;
  abandonedDays: number;
  progressAfter: number;
}

export interface DailyWebhookSummary {
  date: string;
  snapshotDate: string;
  onlineId: string;
  mood: MoodKey;
  moodLabel: MoodLabel;
  roundedHours: number;
  durationFormatted: string;
  totalDeltaSeconds: number;
  games: Array<{
    name: string;
    platformLabel: string;
    deltaSeconds: number;
    durationFormatted: string;
    imageUrl?: string;
  }>;
  deltaTrophies: {
    bronze: number;
    silver: number;
    gold: number;
    platinum: number;
  };
  totalDeltaTrophies: number;
  platinumGames: Array<{
    name: string;
    platform: string;
    platinumNumber?: number;
    imageUrl?: string;
  }>;
  isPersonalRecord: boolean;
  personalRecordDurationFormatted?: string;
  resurrectedGames: ResurrectedGame[];
  chairHeadline: string;
  chairStatus: string;
  touchGrassBadge: string;
  touchGrassPct: number;
  vaultTotalPlatinums: number;
  vaultTotalTrophies: number;
  vaultTrophyLevel: number;
}

export interface WebhookPublicConfig {
  storageConfigured: boolean;
  telegramOfficialBotConfigured: boolean;
  telegramBotUsername: string | null;
}

export interface SendWebhookResult {
  ok: boolean;
  status?: number;
  error?: string;
  permanentFailure?: boolean;
}

export interface DispatchResult {
  date: string;
  skippedAlreadyDispatched: boolean;
  totalSubscriptions: number;
  eligible: number;
  sent: number;
  failed: number;
  removedPermanent: number;
  errors: Array<{
    id: string;
    kind: WebhookKind;
    error: string;
  }>;
}
