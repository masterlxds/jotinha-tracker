export const PHYSICAL_MEDIA_START_ISO = "2027-01-01T00:00:00-03:00";
export const PHYSICAL_MEDIA_END_ISO = "2028-01-01T00:00:00-03:00";

export const PHYSICAL_MEDIA_START_MS = Date.parse(PHYSICAL_MEDIA_START_ISO);
export const PHYSICAL_MEDIA_END_MS = Date.parse(PHYSICAL_MEDIA_END_ISO);

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export interface PhysicalMediaCountdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingMs: number;
  progressPct: number;
  progressLabel: string;
  isFinished: boolean;
}

export function padCountdownUnit(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, "0");
}

export function formatProgressPt(pct: number): string {
  const clamped = Math.max(0, Math.min(100, pct));
  return `${clamped.toFixed(1).replace(".", ",")}%`;
}

export function computePhysicalMediaCountdown(
  now: number | Date = Date.now()
): PhysicalMediaCountdown {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : PHYSICAL_MEDIA_START_MS;

  const rawRemainingMs = PHYSICAL_MEDIA_END_MS - safeNowMs;
  const totalRemainingMs = Math.max(0, rawRemainingMs);
  const isFinished = rawRemainingMs <= 0;

  const days = Math.floor(totalRemainingMs / MS_PER_DAY);
  const hours = Math.floor((totalRemainingMs % MS_PER_DAY) / MS_PER_HOUR);
  const minutes = Math.floor((totalRemainingMs % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((totalRemainingMs % MS_PER_MINUTE) / MS_PER_SECOND);

  const totalSpanMs = PHYSICAL_MEDIA_END_MS - PHYSICAL_MEDIA_START_MS;
  const elapsedMs = safeNowMs - PHYSICAL_MEDIA_START_MS;
  const progressPct =
    totalSpanMs <= 0
      ? 100
      : Math.max(0, Math.min(100, (elapsedMs / totalSpanMs) * 100));

  return {
    days,
    hours,
    minutes,
    seconds,
    totalRemainingMs,
    progressPct,
    progressLabel: formatProgressPt(progressPct),
    isFinished,
  };
}
