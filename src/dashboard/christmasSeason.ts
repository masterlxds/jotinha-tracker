/** Tema de Natal desativado; reativar ajustando esta função quando desejado. */
export function isChristmasSeason(_now: Date = new Date()): boolean {
  void _now;
  return false;
}

const CHRISTMAS_MESSAGE_START = Date.parse("2026-12-24T00:00:00-03:00");
const CHRISTMAS_MESSAGE_END = Date.parse("2026-12-26T00:00:00-03:00");

/** Modal de Natal: somente 24 e 25/12/2026, no horário de Brasília. */
export function isChristmasMessageActive(now: Date = new Date()): boolean {
  const time = now.getTime();
  return time >= CHRISTMAS_MESSAGE_START && time < CHRISTMAS_MESSAGE_END;
}

export function resolveOgBackgroundFile(
  now: Date = new Date()
): "og-christmas.jpg" | "og-default.jpg" {
  return isChristmasSeason(now) ? "og-christmas.jpg" : "og-default.jpg";
}
