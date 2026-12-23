const SAO_PAULO_MONTH_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  month: "2-digit",
  day: "2-digit",
});

export function isChristmasSeason(now: Date = new Date()): boolean {
  const parts = SAO_PAULO_MONTH_DAY_FORMATTER.formatToParts(now);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return month === 12 && day >= 1 && day <= 29;
}

export function resolveOgBackgroundFile(
  now: Date = new Date()
): "og-christmas.jpg" | "og-default.jpg" {
  return isChristmasSeason(now) ? "og-christmas.jpg" : "og-default.jpg";
}
