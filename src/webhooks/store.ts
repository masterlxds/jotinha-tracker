import type { StoredWebhookSubscription, WebhookPublicConfig } from "./types.js";

const SUBS_KEY = "jotinha:webhooks:subs";
const TARGETS_KEY = "jotinha:webhooks:targets";
const DISPATCHED_PREFIX = "jotinha:webhooks:dispatched:";
const RATE_LIMIT_PREFIX = "jotinha:webhooks:rl:";
const DISPATCHED_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 dias
const REQUEST_TIMEOUT_MS = 10_000;

export interface WebhookStore {
  list(): Promise<StoredWebhookSubscription[]>;
  get(id: string): Promise<StoredWebhookSubscription | null>;
  findIdByTargetHash(targetHash: string): Promise<string | null>;
  create(sub: StoredWebhookSubscription): Promise<void>;
  remove(id: string): Promise<boolean>;
  count(): Promise<number>;
  hasDispatchedDate(date: string): Promise<boolean>;
  markDispatchedDate(date: string): Promise<void>;
  checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<boolean>;
}

interface UpstashResponse<T = unknown> {
  result?: T;
  error?: string;
}

function cloneSubscription(
  sub: StoredWebhookSubscription
): StoredWebhookSubscription {
  return {
    ...sub,
    events: { ...sub.events },
  };
}

export class UpstashWebhookStore implements WebhookStore {
  private readonly cleanUrl: string;

  constructor(
    restUrl: string,
    private readonly restToken: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    this.cleanUrl = restUrl.replace(/\/+$/, "");
  }

  private async command<T = unknown>(
    args: Array<string | number>
  ): Promise<T> {
    const res = await this.fetchImpl(this.cleanUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const rawText = await res.text();
    let parsed: UpstashResponse<T> | null = null;
    try {
      parsed = JSON.parse(rawText) as UpstashResponse<T>;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const detail = parsed?.error || rawText.slice(0, 200) || `HTTP ${res.status}`;
      throw new Error(`Upstash Redis HTTP ${res.status}: ${detail}`);
    }

    if (parsed?.error) {
      throw new Error(`Upstash Redis erro: ${parsed.error}`);
    }

    return (parsed ? parsed.result : undefined) as T;
  }

  private async pipeline(
    commands: Array<Array<string | number>>
  ): Promise<unknown[]> {
    const res = await this.fetchImpl(`${this.cleanUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const rawText = await res.text();
    if (!res.ok) {
      throw new Error(
        `Upstash Redis pipeline HTTP ${res.status}: ${rawText.slice(0, 200)}`
      );
    }

    const parsed = JSON.parse(rawText) as UpstashResponse[];
    if (!Array.isArray(parsed)) {
      throw new Error("Resposta inválida do pipeline do Upstash Redis.");
    }

    return parsed.map((entry) => {
      if (entry?.error) {
        throw new Error(`Upstash Redis pipeline erro: ${entry.error}`);
      }
      return entry?.result;
    });
  }

  async list(): Promise<StoredWebhookSubscription[]> {
    const raw = await this.command<string[] | null>(["HGETALL", SUBS_KEY]);
    if (!Array.isArray(raw) || raw.length === 0) {
      return [];
    }

    const subs: StoredWebhookSubscription[] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const payload = raw[i + 1];
      if (typeof payload !== "string") continue;
      try {
        subs.push(JSON.parse(payload) as StoredWebhookSubscription);
      } catch {
        // Ignora entrada corrompida sem derrubar a listagem inteira
      }
    }

    return subs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async get(id: string): Promise<StoredWebhookSubscription | null> {
    const raw = await this.command<string | null>(["HGET", SUBS_KEY, id]);
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw !== "string") {
      return null;
    }
    return JSON.parse(raw) as StoredWebhookSubscription;
  }

  async findIdByTargetHash(targetHash: string): Promise<string | null> {
    const id = await this.command<string | null>([
      "HGET",
      TARGETS_KEY,
      targetHash,
    ]);
    return typeof id === "string" && id.length > 0 ? id : null;
  }

  async create(sub: StoredWebhookSubscription): Promise<void> {
    await this.pipeline([
      ["HSET", SUBS_KEY, sub.id, JSON.stringify(sub)],
      ["HSET", TARGETS_KEY, sub.targetHash, sub.id],
    ]);
  }

  async remove(id: string): Promise<boolean> {
    const existing = await this.get(id);
    if (!existing) {
      return false;
    }

    const mappedId = await this.findIdByTargetHash(existing.targetHash);
    const commands: Array<Array<string | number>> = [["HDEL", SUBS_KEY, id]];
    if (mappedId === id) {
      commands.push(["HDEL", TARGETS_KEY, existing.targetHash]);
    }

    const results = await this.pipeline(commands);
    return Number(results[0]) > 0;
  }

  async count(): Promise<number> {
    const value = await this.command<number | null>(["HLEN", SUBS_KEY]);
    return typeof value === "number" ? value : 0;
  }

  async hasDispatchedDate(date: string): Promise<boolean> {
    const value = await this.command<string | number | null>([
      "GET",
      `${DISPATCHED_PREFIX}${date}`,
    ]);
    return value !== null && value !== undefined && String(value) === "1";
  }

  async markDispatchedDate(date: string): Promise<void> {
    await this.command([
      "SET",
      `${DISPATCHED_PREFIX}${date}`,
      "1",
      "EX",
      DISPATCHED_TTL_SECONDS,
    ]);
  }

  async checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<boolean> {
    const safeWindow = Math.max(1, Math.floor(windowSeconds));
    const redisKey = `${RATE_LIMIT_PREFIX}${key}`;
    const count = Number(await this.command<number>(["INCR", redisKey]));
    if (count === 1) {
      await this.command(["EXPIRE", redisKey, safeWindow]);
    }
    return count <= limit;
  }
}

interface RateLimitBucket {
  count: number;
  expiresAt: number;
}

function incrementRateLimitBucket(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  limit: number,
  windowSeconds: number
): boolean {
  const now = Date.now();
  if (buckets.size > 1000) {
    for (const [k, bucket] of buckets) {
      if (bucket.expiresAt <= now) {
        buckets.delete(k);
      }
    }
  }

  const safeWindowMs = Math.max(1, Math.floor(windowSeconds)) * 1000;
  const existing = buckets.get(key);
  if (!existing || existing.expiresAt <= now) {
    const next: RateLimitBucket = { count: 1, expiresAt: now + safeWindowMs };
    buckets.set(key, next);
    return next.count <= limit;
  }

  existing.count += 1;
  return existing.count <= limit;
}

export class MemoryWebhookStore implements WebhookStore {
  private readonly subs = new Map<string, StoredWebhookSubscription>();
  private readonly targets = new Map<string, string>();
  private readonly dispatched = new Map<string, number>();
  private readonly rateLimits = new Map<string, RateLimitBucket>();

  async list(): Promise<StoredWebhookSubscription[]> {
    return [...this.subs.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(cloneSubscription);
  }

  async get(id: string): Promise<StoredWebhookSubscription | null> {
    const found = this.subs.get(id);
    return found ? cloneSubscription(found) : null;
  }

  async findIdByTargetHash(targetHash: string): Promise<string | null> {
    return this.targets.get(targetHash) ?? null;
  }

  async create(sub: StoredWebhookSubscription): Promise<void> {
    this.subs.set(sub.id, cloneSubscription(sub));
    this.targets.set(sub.targetHash, sub.id);
  }

  async remove(id: string): Promise<boolean> {
    const existing = this.subs.get(id);
    if (!existing) {
      return false;
    }
    this.subs.delete(id);
    if (this.targets.get(existing.targetHash) === id) {
      this.targets.delete(existing.targetHash);
    }
    return true;
  }

  async count(): Promise<number> {
    return this.subs.size;
  }

  async hasDispatchedDate(date: string): Promise<boolean> {
    const expiresAt = this.dispatched.get(date);
    if (expiresAt === undefined) {
      return false;
    }
    if (expiresAt <= Date.now()) {
      this.dispatched.delete(date);
      return false;
    }
    return true;
  }

  async markDispatchedDate(date: string): Promise<void> {
    this.dispatched.set(date, Date.now() + DISPATCHED_TTL_SECONDS * 1000);
  }

  async checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<boolean> {
    return incrementRateLimitBucket(this.rateLimits, key, limit, windowSeconds);
  }
}

const memoryFallbackBuckets = new Map<string, RateLimitBucket>();

export function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): boolean {
  return incrementRateLimitBucket(
    memoryFallbackBuckets,
    key,
    limit,
    windowSeconds
  );
}

function readRedisEnv(): { restUrl: string; restToken: string } | null {
  const restUrl =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim() ||
    "";
  const restToken =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim() ||
    "";

  if (!restUrl || !restToken) {
    return null;
  }
  return { restUrl, restToken };
}

export function getConfiguredWebhookStore(): WebhookStore | null {
  const env = readRedisEnv();
  if (!env) {
    return null;
  }
  return new UpstashWebhookStore(env.restUrl, env.restToken);
}

export function getWebhookPublicConfig(): WebhookPublicConfig {
  const storageConfigured = readRedisEnv() !== null;
  const telegramOfficialBotConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim()
  );
  const rawUsername = (
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim() ||
    process.env.TELEGRAM_BOT_USERNAME?.trim() ||
    ""
  ).replace(/^@+/, "");

  return {
    storageConfigured,
    telegramOfficialBotConfigured,
    telegramBotUsername: rawUsername.length > 0 ? rawUsername : null,
  };
}
