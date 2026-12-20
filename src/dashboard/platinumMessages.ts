export const PLATINUM_MESSAGES: readonly string[] = [
  "Mais uma platina pro cofre — {game} fechado em 100% na conta ({num})!",
  "100% conquistado em {game}! A estante de troféus acabou de receber a #{num}.",
  "Chuva de confete dourado! O DualSense merece moldura depois dessa platina #{num} em {game}.",
  "Licença para platinar renovada com sucesso — {game} dominado sem piedade (#{num}).",
  "Até os colecionáveis mais escondidos de {game} pediram arrego na platina #{num}.",
  "Troféu azul brilhando na tela! {game} completo do início aos créditos (#{num}).",
  "Mais um título riscado da lista: {game} recebeu o selo máximo de dedicação na platina #{num}.",
  "O som da platina #{num} ecoou pela sala inteira! {game} finalizado com maestria.",
  "Nem um troféu perdível escapou em {game} — execução cirúrgica até a platina #{num}.",
  "A platina #{num} chegou com estilo em {game}! Hora de escolher a próxima vítima.",
  "Poeira? Nunca! Esse 100% de {game} vai brilhar no perfil pra sempre (#{num}).",
  "Os desenvolvedores esconderam segredos em {game}, mas Jotinha achou todos na platina #{num}.",
  "Dia oficial de comemoração na PSN — {game} rendeu a platina #{num}!",
  "Respeito máximo! {game} explorado, dominado e platinado sem deixar migalha (#{num}).",
  "Platina #{num} na conta com {game}! Agora é bater no peito e admirar o card dourado.",
] as const;

export function formatPlatinumMessage(
  index: number,
  gameName: string,
  platNumber?: number
): string {
  const count = PLATINUM_MESSAGES.length;
  const safeIndex = Number.isFinite(index)
    ? ((Math.trunc(index) % count) + count) % count
    : 0;

  let template = PLATINUM_MESSAGES[safeIndex];
  const safeGame = gameName.trim() || "o jogo";

  template = template.replaceAll("{game}", safeGame);

  if (typeof platNumber === "number" && Number.isFinite(platNumber) && platNumber > 0) {
    const formattedNum = String(Math.trunc(platNumber));
    template = template
      .replaceAll("#{num}", `#${formattedNum}`)
      .replaceAll("{num}", `#${formattedNum}`);
  } else {
    template = template
      .replaceAll(" (#{num})", "")
      .replaceAll(" ({num})", "")
      .replaceAll(" #{num}", "")
      .replaceAll(" {num}", "")
      .replaceAll("#{num} ", "")
      .replaceAll("{num} ", "")
      .replaceAll("#{num}", "")
      .replaceAll("{num}", "");
  }

  return template.replace(/\s{2,}/g, " ").trim();
}
