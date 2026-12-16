/**
 * Converte uma string de duração ISO 8601 da PSN (ex: "PT228H56M33S", "P1DT2H3M4S", "PT45M")
 * em total de segundos inteiros.
 */
export function parseIsoDurationToSeconds(isoDuration: string | null | undefined): number {
  if (!isoDuration || typeof isoDuration !== "string") {
    return 0;
  }

  const trimmed = isoDuration.trim();
  const match = trimmed.match(
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i
  );

  if (!match) {
    return 0;
  }

  const days = match[1] ? Number.parseInt(match[1], 10) : 0;
  const hours = match[2] ? Number.parseInt(match[2], 10) : 0;
  const minutes = match[3] ? Number.parseInt(match[3], 10) : 0;
  const seconds = match[4] ? Math.round(Number.parseFloat(match[4])) : 0;

  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

/**
 * Formata segundos em texto legível (ex: "2h 15m", "45m", "< 1m").
 */
export function formatSeconds(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0m";
  if (totalSeconds < 60) return "< 1m";

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}
