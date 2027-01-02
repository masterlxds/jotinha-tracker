const NEW_YEAR_SEASON_START = Date.parse("2026-12-28T00:00:00-03:00");
const NEW_YEAR_SEASON_END = Date.parse("2027-01-02T00:00:00-03:00");

/** Temporada de Ano Novo 2027: de 28/12/2026 a 01/01/2027 (encerrada antecipadamente em 02/01/2027) (horário de Brasília). */
export function isNewYearSeason(now: Date = new Date()): boolean {
  const time = now.getTime();
  return time >= NEW_YEAR_SEASON_START && time < NEW_YEAR_SEASON_END;
}

/** Mensagem especial de Ano Novo 2027: mesma janela sazonal em BRT. */
export function isNewYearMessageActive(now: Date = new Date()): boolean {
  return isNewYearSeason(now);
}
