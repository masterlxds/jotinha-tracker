# Plano de Implementação — Jotinha Tracker (Next.js + Vercel + Feed RSS)

Este documento descreve o estado atual exato do repositório, o blueprint visual aprovado pelo usuário, os contratos TypeScript entre módulos e a estratégia de orquestração com subagentes **Gemini Neon (`medium` reasoning)** e **Gemini Helium** para finalizar a implementação em uma nova sessão com contexto limpo.

---

## 1. Regras Obrigatórias de Orquestração

1. **Papel estrito de Orquestrador:** O agente principal **não** deve escrever código de aplicação diretamente; deve apenas coordenar a execução delegando tarefas via `delegate_task` (`isolation: "shared"`, `mode: "async"`), encerrando o turno após lançar cada onda para aguardar o wakeup automático (sem polling com `task_status` ou `sleep`).
2. **Chamada inicial obrigatória na nova sessão:** Chame `orchestrator_capabilities` **uma única vez** antes do primeiro `delegate_task`.
3. **Modelos e Reasoning permitidos:**
   - **Gemini Neon (`medium` reasoning):**
     ```json
     {
       "providerInstanceId": "antigravity",
       "model": "gemini-4-neon",
       "options": { "thought_level": "medium" }
     }
     ```
   - **Gemini Helium:**
     ```json
     {
       "providerInstanceId": "antigravity",
       "model": "gemini-helium"
     }
     ```
     *(Nota: `gemini-helium` não expõe a opção `thought_level` no catálogo; não passe `options` para o Helium para evitar erro de validação).*
4. **Links de threads delegadas:** Na resposta final ao usuário, mencione cada tarefa delegada usando o campo `link` retornado pelo `delegate_task` **verbatim**.

---

## 2. O que JÁ ESTÁ PRONTO no Repositório (Não Refazer!)

A etapa de fundação e as rotas de entrada do Next.js já foram aplicadas e validadas (`npm test` passando 6/6):

- **Snapshots sincronizados:** `data/snapshots/J-Gates1/` já contém `2026-12-16.json` até `2026-12-20.json`.
- **Imagens situacionais reais em `assets/`:**
  - `assets/Jota-01.jpeg` (≤ 3h — *Jogatina Tranquila*)
  - `assets/Jota-02.jpeg` (3h–5h — *Grind*)
  - `assets/Jota-03.jpeg` (> 5h — *Maratona*)
  - `assets/Jota-plat.jpeg` (Platina conquistada — *Parabéns pela platina*)
- **Configuração Next.js 16 + TypeScript:**
  - `package.json` (`next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, scripts `dev`, `build: "next build --webpack"`, `start`, mantendo `collect`, `report`, `typecheck`, `test`).
  - `next.config.mjs` (`outputFileTracingIncludes` incluindo `./assets/**/*` e `./data/snapshots/**/*`, `images.remotePatterns` para `image.api.playstation.com`, e `extensionAlias` `.js -> .ts/.tsx` no webpack).
  - `tsconfig.json` e `.gitignore` atualizados.
- **Propagação de ícones da PSN no core:**
  - `src/storage/types.ts`, `src/psn/fetchPlayerTrophies.ts` e `src/report/diff.ts` já propagam `imageUrl` (em `DailyGameDelta` e `GameSummary`) e `iconUrl` (em `TrophyTitleSnapshot` e `DailyTrophyTitleDelta`).
- **Rotas App Router e Documentação já criadas:**
  - `app/layout.tsx` (`lang="pt-BR"`, autodiscovery RSS `/rss.xml`, importa `./globals.css`)
  - `app/page.tsx` (Server Component lendo `?preview=chill|grind|marathon|plat`, chamando `loadDashboardData({ previewMood })` e renderizando `<DashboardClient data={data} />`)
  - `app/api/banner/[slot]/route.ts` (serve o banner resolvido por `resolveBannerAsset(slot)` direto de `assets/` com cache HTTP)
  - `app/rss.xml/route.ts` (serve o XML RSS 2.0 gerado por `generateRssXml(data, siteOrigin)`)
  - `README.md` (já atualizado com instruções de Vercel, banners e RSS)
- **Blueprint visual aprovado salvo no repositório:**
  - `docs/mockup-approved.html` — referência exata de layout, cores Vice City (GTA VI roxo/rosa/ciano/dourado), estética AI Slop e responsividade aprovada pelo usuário.

---

## 3. Regras de Produto & Design Aprovadas pelo Usuário

1. **Header (baseado no mockup aprovado `docs/mockup-approved.html`):**
   - Faixa Art-Deco superior de 4 cores (`.deco-stripes`), título `JOTINHA TRACKER` (**proibido** escrever `"Ocean Drive Edition"`), subtítulo com Account ID, pills `🤖 Curado por 14 IAs em consenso`, `J-Gates1 · Lv. 571` e botão `📡 Feed RSS` que abre/fecha o drawer `#rssDrawer` (com URL `/rss.xml`, botão de copiar URL, link para abrir o XML e prévia dos 2 últimos itens do feed).
2. **Hero Banner & Card de Platina:**
   - A imagem do banner (`16:9`) deve ficar **100% limpa e sem filtro CSS** (`filter: none`, **zero** overlays escuros, **zero** badges ou textos em cima da arte!).
   - Usar **apenas** os 4 termos aprovados para o estado situacional:
     - `deltaTrophies.platinum > 0` → **`Parabéns pela platina`** (`Jota-plat`)
     - senão `horas <= 3` → **`Jogatina Tranquila`** (`Jota-01`)
     - senão `3 < horas <= 5` → **`Grind`** (`jota-02`)
     - senão `horas > 5` → **`Maratona`** (`Jota-03`)
   - Manchete principal: **`Ontem Jotinha jogou X h`**, onde `X = totalDeltaSeconds <= 0 ? 0 : Math.ceil(totalDeltaSeconds / 3600)` (sempre arredondado para cima).
   - **Textos banidos em toda a interface:** `"Ocean Drive Edition"`, `"Regra:"`, `"REGRA:"`, `"Hours <="`, `"arredondado p/ cima"`, `"arred."`, `"ceil"`, `"demo"`, `"DEMO"`, `"REAL"`, `"JOTINHA ZEROU A VIDA EM VICE CITY"`.
   - **Card da Platina:** Quando houver platina no dia (ou em `/?preview=plat`), exibir o card dourado/magenta com o ícone PSN do jogo platinado, `★ PLATINA #{num} · {nome} (100%)`, e **selecionar aleatoriamente 1 entre 15 frases criativas em português sobre platinar o jogo** (com botão `🎲` para sortear outra frase). Nos dias normais, exibir o `.plat-card.normal-mode` com o jogo principal do dia e comentário curto bem-humorado. Abaixo do card, manter os 3 mini-stats (`Platinas`, `Troféus`, `Biblioteca`).
   - Em produção (`/`), **não** exibir barra fixa de botões de simulação; exibir barra de troca rápida apenas quando `data.isPreviewMode === true` (`/?preview=...`).
3. **Boletim Semanal (estilo Leonida Daily + suporte multi-jogo no mesmo dia):**
   - Navegação por semana (`◀` / `▶`) agrupando dias reais de segunda a domingo (`Seg` → `Dom`), altura fixa `220px` no palco do gráfico.
   - **1 jogo no dia:** barra neon única + ícone da PSN (`28x28`) acima de `{roundedHours}h`.
   - **2+ jogos no mesmo dia:** barra vertical **segmentada proporcionalmente** ao tempo de cada jogo (`flex: "${g.deltaSeconds} 1 0%"`, gradientes Vice City distintos por jogo com divisor de `1px`) + **cluster horizontal de ícones da PSN sobrepostos** (`24x24`, `margin-left: -7px`, até 3 ícones + badge `+N` se `> 3`) acima de `{roundedHours}h`. Mini-badge `🏆` nos dias com platina.
   - Faixa `#dayDossier` abaixo do gráfico listando **todos os jogos registrados no dia selecionado** (ícone PSN, bolinha da cor do segmento, nome do jogo e duração `Xh Ym`) + total do dia.
4. **Recorde Pessoal (`PROCURADO · VIVO OU NO DUALSENSE`):**
   - Cartaz tracejado dourado estilo Leonida Daily destacando o dia com maior `totalDeltaSeconds` de todo o histórico monitorado (capa inclinada do jogo principal, duração exata + badge `{roundedHours} h`, nome do jogo, data/dia da semana/plataforma e `RECOMPENSA: 1 copo de água e descanso no pulso.`).
5. **Cofre PSN de Jailson:**
   - Card com `{totalLibraryGames} jogos`, grade de 6 células (`Nível`, `Platinas`, `Ouro`, `Prata`, `Bronze`, `Total`) e lista `MAIS JOGADOS NO COFRE` com os Top 2 jogos históricos por tempo acumulado e seus ícones da PSN (`176,8h`, `116,3h`).
6. **Termômetro de Cadeira Gamer (dinâmico pelas horas do dia):**
   - Muda a porcentagem, largura da barra, cor e frase de status conforme as horas do dia inspecionado (inicia com as horas de ontem e atualiza ao clicar em qualquer barra do `Boletim Semanal`).
7. **Touch Grass Meter™ (com o total da semana):**
   - Exibe o **Total da semana** (`Total da semana: Xh Ym`) e calcula a porcentagem inversa de exposição solar a partir das horas totais da semana selecionada no `Boletim Semanal`, movendo o marcador neon ao navegar entre semanas (`◀` / `▶`).
8. **Feed RSS (`/rss.xml`):**
   - RSS 2.0 + Atom + `content:encoded` + `<enclosure>` apontando para `${siteOrigin}/api/banner/${mood}`, `<guid isPermaLink="false">jotinha-tracker:${onlineId}:${date}</guid>` determinístico e resumo HTML com banner, jogos do dia (com ícones da PSN) e troféus.

---

## 4. O que FALTA Implementar — Ondas de Execução

### Onda 1 (Paralela — 2 Agentes `gemini-4-neon` com `thought_level: "medium"` em conjuntos de arquivos 100% disjuntos)

Dispare **em paralelo** via `delegate_task`:

#### Agente 1A — Camada de Dados, Banners, Frases de Platina, RSS XML e Testes (`gemini-4-neon`, `thought_level: "medium"`)
**Arquivos exclusivos (NÃO tocar em `app/` nem `src/components/`):**
- `src/dashboard/platinumMessages.ts`
- `src/dashboard/bannerAssets.ts`
- `src/dashboard/buildDashboardData.ts`
- `src/dashboard/generateRss.ts`
- `tests/dashboard.test.ts`
- `tests/rss.test.ts`

**Contratos exatos esperados pelas rotas já existentes em `app/`:**
1. `src/dashboard/bannerAssets.ts`:
   - `export type BannerSlot = "chill" | "grind" | "marathon" | "plat";`
   - `export interface ResolvedBannerAsset { slot: BannerSlot; filePath: string; fileName: string; mimeType: string; sizeBytes: number; }`
   - `export async function resolveBannerAsset(slot: string, assetsDir?: string): Promise<ResolvedBannerAsset | null>`
   - Mapear `chill -> jota-01`, `grind -> jota-02`, `marathon -> jota-03`, `plat -> jota-plat`, buscando de forma *case-insensitive* em `assets/` nas extensões `.jpg`, `.jpeg`, `.png`, `.webp`.
2. `src/dashboard/platinumMessages.ts`:
   - `export const PLATINUM_MESSAGES: readonly string[]` (15 templates únicos em PT-BR com `{game}` e `#{num}`, zero `"ZEROU A VIDA"`).
   - `export function formatPlatinumMessage(index: number, gameName: string, platNumber?: number): string`
3. `src/dashboard/buildDashboardData.ts`:
   - Exportar tipos: `MoodKey`, `MoodLabel`, `DashboardGameEntry`, `DashboardPlatinumGain`, `DashboardDay`, `DashboardWeek`, `DashboardHero`, `DashboardPersonalRecord`, `DashboardVaultGame`, `DashboardVault`, `RssPreviewItem`, `DashboardData` (conforme detalhado abaixo e consumido por `app/page.tsx` e `DashboardClient.tsx`).
   - Exportar helpers puros compartilhados:
     - `formatDurationPt(totalSeconds: number): string`
     - `computeChairThermometer(daySeconds: number): { pct: number; headline: string; status: string; tier: "cold" | "warm" | "hot" | "critical" }`
       - `pct = dayHours <= 0 ? 18 : Math.min(100, Math.round(22 + (dayHours / 7.5) * 78))`
     - `computeTouchGrass(weekSeconds: number): { pct: number; badge: string; status: string; weekDurationFormatted: string }`
       - `pct = Math.max(5, Math.min(100, Math.round(100 - (weekHours / 35) * 95)))`
   - Exportar `buildDashboardDataFromSnapshots(rawSnapshots: PlayerDailySnapshot[], options?: { previewMood?: MoodKey }): DashboardData` e `loadDashboardData(options?: { player?: string; snapshotsDir?: string; previewMood?: MoodKey }): Promise<DashboardData>`:
     - Selecionar automaticamente `process.env.PSN_ONLINE_ID` ou o primeiro player de `FileSnapshotStore.listPlayers()`.
     - Suportar `>= 2` snapshots via `buildActivityReport` e `1` snapshot (`isBaselineOnly: true`) sem lançar erro.
     - Fazer fallback de `imageUrl` para títulos de troféu/platina cruzando o nome normalizado (`toLowerCase().replace(/[®™]/g, "").trim()`) com `latestSnapshot.games`.
     - Quando `options?.previewMood` for informado (`chill | grind | marathon | plat`), sobrescrever `hero` (`isPreviewMode: true`) usando jogos/platinas reais do `latestSnapshot` para permitir testar qualquer estado via `/?preview=plat`.
     - Agrupar dias em semanas `Seg` → `Dom` (`weeks`), sempre com 7 posições por semana.
4. `src/dashboard/generateRss.ts`:
   - `export async function generateRssXml(data: DashboardData, siteOrigin: string): Promise<string>`
   - Gerar RSS 2.0 válido com `xmlns:atom` e `xmlns:content`, até 60 dias (`allTrackedDaysDesc`), `<guid isPermaLink="false">jotinha-tracker:${data.onlineId}:${day.date}</guid>`, `<enclosure>` com tamanho real via `resolveBannerAsset(day.mood)` e HTML rico em `<content:encoded>`.
5. Criar `tests/dashboard.test.ts` e `tests/rss.test.ts` cobrindo todas as regras acima e validar com `npm test`.

**Estrutura exata de `DashboardData` (contrato compartilhado entre Agente 1A e Agente 1B):**
```ts
export type MoodKey = "chill" | "grind" | "marathon" | "plat";
export type MoodLabel = "Jogatina Tranquila" | "Grind" | "Maratona" | "Parabéns pela platina";

export interface DashboardGameEntry {
  titleId: string;
  name: string;
  category: string;
  platformLabel: string;
  imageUrl?: string;
  deltaSeconds: number;
  deltaSessions: number;
}

export interface DashboardPlatinumGain {
  npCommunicationId: string;
  name: string;
  platform: string;
  imageUrl?: string;
  platinumNumber?: number;
}

export interface DashboardDay {
  date: string;
  dayOfWeekShort: string;
  dayMonth: string;
  fullLabel: string;
  capturedAt?: string;
  isTracked: boolean;
  totalDeltaSeconds: number;
  roundedHours: number;
  totalDeltaSessions: number;
  mood: MoodKey;
  moodLabel: MoodLabel;
  bannerUrl: string;
  hasPlatinum: boolean;
  platinumGames: DashboardPlatinumGain[];
  games: DashboardGameEntry[];
  deltaTrophies: { bronze: number; silver: number; gold: number; platinum: number };
}

export interface DashboardWeek {
  id: string;
  weekStart: string;
  weekEnd: string;
  rangeLabel: string;
  totalWeekSeconds: number;
  activeDaysCount: number;
  maxScaleHours: number;
  days: DashboardDay[];
}

export interface DashboardHero {
  date: string;
  mood: MoodKey;
  moodLabel: MoodLabel;
  bannerSlot: MoodKey;
  bannerUrl: string;
  headline: string;
  totalDeltaSeconds: number;
  roundedHours: number;
  durationFormatted: string;
  subtitle: string;
  primaryGame?: {
    name: string;
    platformLabel: string;
    imageUrl?: string;
  };
  platinumGain?: {
    name: string;
    platformLabel: string;
    imageUrl?: string;
    platinumNumber: number;
    initialMessageIndex: number;
  };
}

export interface DashboardPersonalRecord {
  date: string;
  formattedDate: string;
  dayOfWeekShort: string;
  totalDeltaSeconds: number;
  durationFormatted: string;
  roundedHours: number;
  primaryGameName: string;
  primaryGamePlatform: string;
  primaryGameImageUrl?: string;
  extraGamesCount: number;
}

export interface DashboardVaultGame {
  titleId: string;
  name: string;
  platformLabel: string;
  imageUrl?: string;
  totalSeconds: number;
  hoursFormatted: string;
}

export interface DashboardVault {
  onlineId: string;
  accountId: string;
  totalLibraryGames: number;
  trophyLevel: number;
  trophies: {
    platinum: number;
    gold: number;
    silver: number;
    bronze: number;
    total: number;
  };
  mostPlayedGames: DashboardVaultGame[];
}

export interface RssPreviewItem {
  date: string;
  pubDateFormatted: string;
  title: string;
  summary: string;
  hasPlatinum: boolean;
}

export interface DashboardData {
  onlineId: string;
  accountId: string;
  latestCapturedAt: string;
  isBaselineOnly: boolean;
  isPreviewMode: boolean;
  hero: DashboardHero;
  weeks: DashboardWeek[];
  allTrackedDaysDesc: DashboardDay[];
  personalRecord: DashboardPersonalRecord | null;
  vault: DashboardVault;
  rssPreviewItems: RssPreviewItem[];
}
```

#### Agente 1B — Interface Vice City & CSS Standalone (`gemini-4-neon`, `thought_level: "medium"`)
**Arquivos exclusivos (tocar APENAS nestes 2 arquivos):**
- `app/globals.css`
- `src/components/DashboardClient.tsx`

**Tarefas exatas:**
1. Ler `docs/mockup-approved.html` e portar todo o CSS para `app/globals.css`, **adicionando** as variáveis `:root` do tema escuro Vice City (que no mockup vinham do host T3) e o fundo/container standalone do navegador:
   ```css
   :root {
     --background: #0b0416;
     --foreground: #f8fafc;
     --muted-foreground: #c4b5fd;
     --card: #160829;
     --secondary: #220d3d;
     --border: rgba(168, 85, 247, 0.34);
     --radius: 14px;
     --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
     --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
   }
   ```
   Estilizar `body` com fundo Vice City escuro (`#0b0416` + glows radiais roxo/rosa/ciano, `min-height: 100vh`) e `.app` centralizado (`max-width: 920px; margin: 0 auto; padding: 24px 16px 48px;`).
2. Criar `src/components/DashboardClient.tsx` (`"use client"`, `export default function DashboardClient({ data }: { data: DashboardData })`) importando `computeChairThermometer`, `computeTouchGrass`, `formatDurationPt`, `DashboardData` de `"../dashboard/buildDashboardData.js"` e `PLATINUM_MESSAGES`, `formatPlatinumMessage` de `"../dashboard/platinumMessages.js"`, implementando fielmente as 7 seções aprovadas em `docs/mockup-approved.html`.

---

### Onda 2 (Sequencial — Validação Integrada, Build Next.js e Smoke Tests via `gemini-4-neon` `medium` ou `gemini-helium`)

Após 1A e 1B terminarem, delegar 1 agente de integração/teste (`gemini-4-neon` com `options: { thought_level: "medium" }` para corrigir eventuais detalhes de tipagem, ou `gemini-helium` para smoke checks rápidos) para:
1. Rodar e garantir `exit 0` em:
   - `npm test`
   - `npm run typecheck`
   - `npm run report`
   - `npm run build`
2. Subir temporariamente `npx next start -p 3489` em um único comando auto-limpante (`trap "kill $PID 2>/dev/null || true" EXIT`) e validar HTTP `200` e conteúdo esperado em:
   - `GET /` (contém `"Jotinha Tracker"`, `"Ontem Jotinha jogou"`, `"Boletim Semanal"`, `"Recorde Pessoal"`, `"Cofre PSN de Jailson"`, `"Termômetro de Cadeira Gamer"`, `"Touch Grass Meter"`, `<link rel="alternate" type="application/rss+xml"`, e **zero** termos banidos)
   - `GET /?preview=plat` (contém `"Parabéns pela platina"`)
   - `GET /rss.xml` (`Content-Type: application/rss+xml`, `<rss version="2.0">`, `<item>`, `<enclosure>`)
   - `GET /api/banner/chill`, `/api/banner/grind`, `/api/banner/marathon`, `/api/banner/plat` (`200 OK`, `image/jpeg`, tamanhos > 0 correspondentes aos 4 arquivos em `assets/`).
3. Remover `docs/mockup-approved.html` e `IMPLEMENTATION_PLAN.md` apenas se o usuário pedir limpeza antes do commit final (ou mantê-los documentados conforme preferência do usuário).
