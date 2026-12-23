"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  computeChairThermometer,
  computeTouchGrass,
  formatAutopopReasonPt,
  formatAutopopTileSpeedPt,
  formatDurationPt,
  type DashboardData,
  type DashboardDay,
  type MoodKey,
} from "../dashboard/dashboardShared.js";
import {
  PLATINUM_MESSAGES,
  formatPlatinumMessage,
} from "../dashboard/platinumMessages.js";
import SnowfallOverlay from "./SnowfallOverlay.js";

const CHRISTMAS_BULB_CLASSES = [
  "b-red",
  "b-gold",
  "b-cyan",
  "b-pink",
  "b-grn",
] as const;

interface GamePaletteEntry {
  gradient: string;
  border: string;
  swatch: string;
  fallbackBg: string;
}

const GAME_PALETTE: readonly GamePaletteEntry[] = [
  {
    gradient: "linear-gradient(180deg, #ff2a85 0%, #a855f7 100%)",
    border: "#ff2a85",
    swatch: "#ff2a85",
    fallbackBg: "#be185d",
  },
  {
    gradient: "linear-gradient(180deg, #22d3ee 0%, #2563eb 100%)",
    border: "#22d3ee",
    swatch: "#22d3ee",
    fallbackBg: "#1d4ed8",
  },
  {
    gradient: "linear-gradient(180deg, #facc15 0%, #f97316 100%)",
    border: "#facc15",
    swatch: "#f97316",
    fallbackBg: "#c2410c",
  },
  {
    gradient: "linear-gradient(180deg, #fde047 0%, #ec4899 100%)",
    border: "#fbbf24",
    swatch: "#fbbf24",
    fallbackBg: "#b45309",
  },
  {
    gradient: "linear-gradient(180deg, #34d399 0%, #06b6d4 100%)",
    border: "#34d399",
    swatch: "#10b981",
    fallbackBg: "#047857",
  },
  {
    gradient: "linear-gradient(180deg, #c084fc 0%, #6d28d9 100%)",
    border: "#c084fc",
    swatch: "#a855f7",
    fallbackBg: "#6d28d9",
  },
];

const MOOD_EMOJI: Record<MoodKey, string> = {
  chill: "☀️",
  grind: "🌴",
  marathon: "🌙",
  plat: "🏆",
};

const NORMAL_MODE_COMMENTS: Record<MoodKey, string> = {
  chill:
    "Ritmo leve em Leonida — só uma voltinha estratégica pra soltar o controle antes de esfriar o café.",
  grind:
    "Foco total no sofá: 14 IAs concordam que 'só mais uma missão' virou expediente completo.",
  marathon:
    "Modo madrugada lendária ativado! Até os NPCs de Vice City foram dormir antes do Jotinha.",
  plat: "Dia dourado na PSN — troféu de platina garantido no cofre!",
};

const CHAIR_TIER_STYLES: Record<
  "cold" | "warm" | "hot" | "critical",
  { numColor: string; fillGrad: string; glow: string }
> = {
  cold: {
    numColor: "#22d3ee",
    fillGrad: "linear-gradient(90deg, #06b6d4 0%, #10b981 100%)",
    glow: "0 0 10px rgba(34, 211, 238, 0.5)",
  },
  warm: {
    numColor: "#facc15",
    fillGrad: "linear-gradient(90deg, #fbbf24 0%, #f59e0b 100%)",
    glow: "0 0 10px rgba(251, 191, 36, 0.55)",
  },
  hot: {
    numColor: "#fb923c",
    fillGrad: "linear-gradient(90deg, #f97316 0%, #ec4899 100%)",
    glow: "0 0 10px rgba(249, 115, 22, 0.65)",
  },
  critical: {
    numColor: "#ff2a85",
    fillGrad: "linear-gradient(90deg, #f97316 0%, #ff2a85 55%, #facc15 100%)",
    glow: "0 0 12px rgba(255, 42, 133, 0.75)",
  },
};

function formatIntPt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function getGameInitials(name: string): string {
  const cleaned = name
    .replace(/[®™:–—-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "PSN";
  if (cleaned.length === 1) return cleaned[0].slice(0, 3).toUpperCase();
  return cleaned
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function pickDefaultDayIndex(days: DashboardDay[], preferredDate?: string): number {
  if (days.length === 0) return 0;
  if (preferredDate) {
    const exactIdx = days.findIndex((d) => d.date === preferredDate);
    if (exactIdx !== -1) return exactIdx;
  }
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].isTracked && days[i].totalDeltaSeconds > 0) return i;
  }
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].isTracked) return i;
  }
  return days.length - 1;
}

function renderHeroHeadline(headline: string, roundedHours: number) {
  const token = `${roundedHours} h`;
  const idx = headline.lastIndexOf(token);
  if (idx === -1) return headline;
  return (
    <>
      {headline.slice(0, idx)}
      <span className="hr-num">{token}</span>
      {headline.slice(idx + token.length)}
    </>
  );
}

function GameThumb({
  src,
  alt,
  className,
  fallbackBg = "#6d28d9",
  style,
}: {
  src?: string;
  alt: string;
  className: string;
  fallbackBg?: string;
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={`${className} icon-fallback`}
        style={{ background: fallbackBg, ...style }}
        aria-label={alt}
      >
        {getGameInitials(alt)}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      style={style}
      onError={() => setFailed(true)}
    />
  );
}

export default function DashboardClient({
  data,
  christmasActive = false,
}: {
  data: DashboardData;
  christmasActive?: boolean;
}) {
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [rssOpen, setRssOpen] = useState(false);
  const [rssUrl, setRssUrl] = useState("/rss.xml");
  const [copiedRss, setCopiedRss] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [platMsgIndex, setPlatMsgIndex] = useState<number>(
    data.hero.platinumGain?.initialMessageIndex ?? 0
  );

  const initialWeekIdx = Math.max(0, data.weeks.length - 1);
  const [currentWeekIdx, setCurrentWeekIdx] = useState<number>(initialWeekIdx);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const wk = data.weeks[initialWeekIdx];
    return wk ? pickDefaultDayIndex(wk.days, data.hero.date) : 0;
  });

  // null on initial load -> Chair Thermometer reflects data.hero.totalDeltaSeconds
  // set when user clicks any bar in Boletim Semanal or navigates weeks
  const [inspectedDay, setInspectedDay] = useState<DashboardDay | null>(null);

  // Cemitério dos Dropados: quantas lápides estão visíveis
  const [cemeteryVisible, setCemeteryVisible] = useState(24);

  // Selected game in the Auto-Pop mural
  const [selectedAutopopId, setSelectedAutopopId] = useState<string | null>(null);
  const selectedAutopop = useMemo(
    () =>
      data.autopopPlatinums.find(
        (item) => item.npCommunicationId === selectedAutopopId
      ) ?? null,
    [data.autopopPlatinums, selectedAutopopId]
  );

  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setRssUrl(`${window.location.origin}/rss.xml`);
    }
  }, []);

  useEffect(() => {
    setPlatMsgIndex(data.hero.platinumGain?.initialMessageIndex ?? 0);
  }, [data.hero.platinumGain?.initialMessageIndex, data.hero.mood]);

  const currentWeek = data.weeks[currentWeekIdx] ?? null;
  const selectedDay: DashboardDay | null =
    currentWeek?.days[selectedDayIdx] ?? currentWeek?.days[0] ?? null;

  // Deterministic per-game palette map for the current week
  const weekGamePalette = useMemo(() => {
    const map = new Map<string, GamePaletteEntry>();
    if (!currentWeek) return map;
    let cursor = 0;
    for (const day of currentWeek.days) {
      for (const game of day.games) {
        if (!map.has(game.titleId)) {
          map.set(game.titleId, GAME_PALETTE[cursor % GAME_PALETTE.length]);
          cursor += 1;
        }
      }
    }
    return map;
  }, [currentWeek]);

  const getPaletteForGame = (titleId: string, fallbackIdx = 0): GamePaletteEntry =>
    weekGamePalette.get(titleId) ?? GAME_PALETTE[fallbackIdx % GAME_PALETTE.length];

  const handleCopyRss = () => {
    const markCopied = () => {
      setCopiedRss(true);
      window.setTimeout(() => setCopiedRss(false), 1800);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(rssUrl).then(markCopied, markCopied);
      } else {
        markCopied();
      }
    } catch {
      markCopied();
    }
  };

  // No celular abre a folha nativa (WhatsApp etc.); sem Web Share, copia o link.
  const handleShare = async () => {
    const url = `${window.location.origin}/`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Jotinha Tracker", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch (error) {
      // Fechar a folha de compartilhamento não é erro.
      if (error instanceof Error && error.name === "AbortError") return;
      window.prompt("Copie o link:", url);
    }
  };

  const handleShufflePlatinum = () => {
    if (PLATINUM_MESSAGES.length <= 1) return;
    let nextIdx = Math.floor(Math.random() * PLATINUM_MESSAGES.length);
    if (nextIdx === platMsgIndex) {
      nextIdx = (nextIdx + 1) % PLATINUM_MESSAGES.length;
    }
    setPlatMsgIndex(nextIdx);
  };

  const handleSelectWeek = (nextWeekIdx: number) => {
    const wk = data.weeks[nextWeekIdx];
    if (!wk) return;
    const nextDayIdx = pickDefaultDayIndex(wk.days);
    setCurrentWeekIdx(nextWeekIdx);
    setSelectedDayIdx(nextDayIdx);
    setInspectedDay(wk.days[nextDayIdx] ?? null);
  };

  const handleSelectDay = (dayIdx: number, day: DashboardDay) => {
    setSelectedDayIdx(dayIdx);
    setInspectedDay(day);
  };

  // Chair Thermometer (starts with hero day, updates dynamically on bar click)
  const chairSeconds = inspectedDay
    ? inspectedDay.totalDeltaSeconds
    : data.hero.totalDeltaSeconds;
  const chair = computeChairThermometer(chairSeconds);
  const chairStyle = CHAIR_TIER_STYLES[chair.tier];
  const chairRefLabel = inspectedDay
    ? `${inspectedDay.dayOfWeekShort} ${inspectedDay.dayMonth} · ${formatDurationPt(chairSeconds)}`
    : `Dia: ${formatDurationPt(chairSeconds)}`;

  // Touch Grass Meter (driven by current week total)
  const weekTotalSeconds = currentWeek?.totalWeekSeconds ?? 0;
  const touchGrass = computeTouchGrass(weekTotalSeconds);
  const grassBorderColor =
    touchGrass.pct <= 39 ? "#ff2a85" : touchGrass.pct <= 59 ? "#fbbf24" : "#10b981";

  // Weekly chart scale labels
  const maxScaleHours = Math.max(1, currentWeek?.maxScaleHours ?? 6);
  const midScaleHours = maxScaleHours / 2;
  const midScaleLabel =
    midScaleHours % 1 === 0
      ? `${midScaleHours}h`
      : `${midScaleHours.toFixed(1).replace(".", ",")}h`;

  const activeDaysCount = currentWeek?.activeDaysCount ?? 0;
  const activeDaysLabel =
    activeDaysCount === 1 ? "1 dia ativo" : `${activeDaysCount} dias ativos`;

  const heroPlat = data.hero.platinumGain;
  const heroPrimaryGame = data.hero.primaryGame;
  const normalComment =
    data.hero.totalDeltaSeconds <= 0
      ? "Dia de descanso merecido — controle recarregando na base para a próxima sessão."
      : NORMAL_MODE_COMMENTS[data.hero.mood];

  const rssPreview = data.rssPreviewItems.slice(0, 2);

  return (
    <div className={christmasActive ? "app theme-christmas" : "app"}>
      {christmasActive ? <SnowfallOverlay enabled={snowEnabled} /> : null}
      {/* 1. HEADER BENTO */}
      <header className="bento-card header-card">
        {christmasActive ? (
          <div className="christmas-garland" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                className={`christmas-bulb ${CHRISTMAS_BULB_CLASSES[i % CHRISTMAS_BULB_CLASSES.length]}`}
              />
            ))}
          </div>
        ) : null}
        <div className="deco-stripes" aria-hidden="true">
          <span className="s-cyan" />
          <span className="s-purple" />
          <span className="s-pink" />
          <span className="s-gold" />
        </div>
        <div className="header-top">
          <div className="brand-group">
            <h1 className="brand-title">JOTINHA TRACKER</h1>
            <div className="brand-sub">
              <span>
                Monitoramento diário de gameplay PSN em clima Art-Deco de Leonida ·{" "}
                <span className="mono">ID {data.accountId}</span>
              </span>
            </div>
          </div>
          <div className="header-pills">
            {christmasActive ? (
              <button
                type="button"
                className="pill snow-toggle-btn"
                aria-pressed={snowEnabled}
                onClick={() => setSnowEnabled((prev) => !prev)}
              >
                {snowEnabled ? "❄️ Neve" : "❄️ Neve off"}
              </button>
            ) : null}
            <span className="pill pill-ai">🤖 Curado por 14 IAs em consenso</span>
            <span className="pill pill-psn">
              {data.onlineId} · Lv. {formatIntPt(data.vault.trophyLevel)}
            </span>
            <button
              type="button"
              id="rssToggleBtn"
              className="pill rss-btn"
              aria-expanded={rssOpen}
              aria-controls="rssDrawer"
              onClick={() => setRssOpen((prev) => !prev)}
            >
              📡 Feed RSS
            </button>
            <button type="button" className="pill share-btn" onClick={handleShare}>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              <span aria-live="polite">
                {shareCopied ? "Link copiado!" : "Compartilhar"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Collapsible RSS Drawer */}
      <section
        id="rssDrawer"
        className="bento-card rss-drawer"
        hidden={!rssOpen}
        aria-label="Assinatura Feed RSS"
      >
        <div className="rss-head">
          <span className="rss-title">
            📡 Feed RSS Oficial — <span className="mono">{data.onlineId}</span>
          </span>
          <span className="rss-badge">RSS 2.0 + Atom · Autodiscovery</span>
        </div>
        <div className="rss-endpoint">
          <span className="rss-url mono">{rssUrl}</span>
          <div className="rss-actions">
            <button
              type="button"
              id="rssCopyBtn"
              className="rss-copy-btn"
              onClick={handleCopyRss}
            >
              {copiedRss ? "✅ Copiado!" : "📋 Copiar URL"}
            </button>
            <a
              href="/rss.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="rss-open-link"
            >
              ↗ Abrir XML
            </a>
          </div>
        </div>
        {rssPreview.length > 0 ? (
          <div className="rss-items">
            {rssPreview.map((item) => (
              <article key={item.date} className="rss-item">
                <span className="rss-item-meta mono">{item.pubDateFormatted}</span>
                <span className="rss-item-title">{item.title}</span>
                <span className="rss-item-desc">{item.summary}</span>
              </article>
            ))}
          </div>
        ) : (
          <div className="rss-item">
            <span className="rss-item-desc">
              Assim que houver sessões diárias registradas, os resumos aparecerão automaticamente aqui e no arquivo XML.
            </span>
          </div>
        )}
      </section>

      {/* 2. HERO BANNER & PLATINUM CARD */}
      <section
        id="heroCard"
        className="bento-card hero-card"
        data-state={data.hero.mood}
        aria-label="Resumo diário do Jotinha"
      >
        <div className="hero-grid">
          <div className="banner-frame">
            <img
              className="banner-photo"
              src={data.hero.bannerUrl}
              alt={data.hero.moodLabel}
            />
          </div>

          <div className="hero-info">
            <div className="hero-headline-block">
              <span id="heroMoodChip" className="hero-mood-chip">
                {MOOD_EMOJI[data.hero.mood]} {data.hero.moodLabel}
              </span>
              <h2 id="heroHeadline" className="hero-headline">
                {renderHeroHeadline(data.hero.headline, data.hero.roundedHours)}
              </h2>
              <div id="heroMeta" className="hero-exact-meta">
                {data.hero.subtitle || `${data.hero.durationFormatted} jogados`}
              </div>
            </div>

            {heroPlat ? (
              <div id="platCard" className="plat-card">
                <GameThumb
                  className="plat-icon"
                  src={heroPlat.imageUrl}
                  alt={heroPlat.name}
                  fallbackBg="#b45309"
                />
                <div className="plat-copy">
                  <div className="plat-kicker-row">
                    <span id="platKicker" className="plat-kicker">
                      ★ PLATINA #{heroPlat.platinumNumber} · {heroPlat.name} (100%)
                    </span>
                    <button
                      type="button"
                      id="platShuffleBtn"
                      className="plat-shuffle-btn"
                      title="Sortear outra frase de platina"
                      aria-label="Sortear outra frase de celebração"
                      onClick={handleShufflePlatinum}
                    >
                      🎲
                    </button>
                  </div>
                  <p id="platMsg" className="plat-msg">
                    {formatPlatinumMessage(
                      platMsgIndex,
                      heroPlat.name,
                      heroPlat.platinumNumber
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div id="platCard" className="plat-card normal-mode">
                <GameThumb
                  className="plat-icon"
                  src={heroPrimaryGame?.imageUrl}
                  alt={heroPrimaryGame?.name ?? data.onlineId}
                  fallbackBg="#4c1d95"
                />
                <div className="plat-copy">
                  <div className="plat-kicker-row">
                    <span id="platKicker" className="plat-kicker">
                      {data.isBaselineOnly
                        ? "Primeiro snapshot capturado"
                        : heroPrimaryGame
                          ? `${heroPrimaryGame.name} · ${heroPrimaryGame.platformLabel}`
                          : data.hero.moodLabel}
                    </span>
                  </div>
                  <p id="platMsg" className="plat-msg">
                    {data.isBaselineOnly
                      ? "Base inicial registrada com sucesso! As comparações diárias de tempo jogado e troféus começam no próximo dia."
                      : normalComment}
                  </p>
                </div>
              </div>
            )}

            <div className="hero-mini-stats">
              <div className="mini-stat">
                <span className="mini-stat-label">Platinas</span>
                <span className="mini-stat-val">
                  {formatIntPt(data.vault.trophies.platinum)} 🏆
                </span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">Troféus</span>
                <span className="mini-stat-val">
                  {formatIntPt(data.vault.trophies.total)}
                </span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-label">Biblioteca</span>
                <span className="mini-stat-val">
                  {formatIntPt(data.vault.totalLibraryGames)} jogos
                </span>
              </div>
            </div>
          </div>
        </div>

        {data.isPreviewMode ? (
          <nav
            className="switcher-row"
            aria-label="Troca rápida de visualização"
          >
            <a
              href="/?preview=chill"
              className={`state-btn${data.hero.mood === "chill" ? " active" : ""}`}
              data-target="chill"
            >
              ☀️ Jogatina Tranquila
            </a>
            <a
              href="/?preview=grind"
              className={`state-btn${data.hero.mood === "grind" ? " active" : ""}`}
              data-target="grind"
            >
              🌴 Grind
            </a>
            <a
              href="/?preview=marathon"
              className={`state-btn${data.hero.mood === "marathon" ? " active" : ""}`}
              data-target="marathon"
            >
              🌙 Maratona
            </a>
            <a
              href="/?preview=plat"
              className={`state-btn${data.hero.mood === "plat" ? " active" : ""}`}
              data-target="plat"
            >
              🏆 Parabéns pela platina
            </a>
            <a href="/" className="state-btn state-reset">
              ↩ Voltar
            </a>
          </nav>
        ) : null}
      </section>

      {/* 3. BOLETIM SEMANAL */}
      <section className="weekly-card" aria-label="Boletim semanal de horas jogadas">
        <div className="section-head">
          <div className="section-title-group">
            <h3 className="section-title">📊 BOLETIM SEMANAL</h3>
            <span id="weekTotalBadge" className="chip-total mono">
              {formatDurationPt(weekTotalSeconds)} · {activeDaysLabel}
            </span>
          </div>
          <div className="week-nav">
            <button
              type="button"
              id="prevWeekBtn"
              className="nav-btn"
              aria-label="Semana anterior"
              disabled={currentWeekIdx <= 0}
              onClick={() => handleSelectWeek(currentWeekIdx - 1)}
            >
              ◀
            </button>
            <span id="weekRangeLabel" className="week-range-label mono">
              {currentWeek?.rangeLabel ?? "Sem semana registrada"}
            </span>
            <button
              type="button"
              id="nextWeekBtn"
              className="nav-btn"
              aria-label="Próxima semana"
              disabled={currentWeekIdx >= data.weeks.length - 1}
              onClick={() => handleSelectWeek(currentWeekIdx + 1)}
            >
              ▶
            </button>
          </div>
        </div>

        <div className="chart-stage">
          <div className="chart-grid-guides" aria-hidden="true">
            <div className="chart-grid-line">
              <span id="gridTopLabel" className="mono">
                {maxScaleHours}h
              </span>
            </div>
            <div className="chart-grid-line">
              <span id="gridMidLabel" className="mono">
                {midScaleLabel}
              </span>
            </div>
            <div className="chart-grid-line">
              <span className="mono">0h</span>
            </div>
          </div>

          <div id="chartBars" className="chart-bars">
            {(currentWeek?.days ?? []).map((day, di) => {
              const isZero =
                !day.isTracked ||
                day.totalDeltaSeconds <= 0 ||
                day.games.length === 0;
              const isMulti = !isZero && day.games.length >= 2;
              const isSelected = di === selectedDayIdx;
              const visibleGames = day.games.slice(0, 3);
              const barHeightPx = isZero
                ? 5
                : Math.max(18, Math.round((day.roundedHours / maxScaleHours) * 122));

              return (
                <button
                  key={day.date}
                  type="button"
                  className={`bar-col${isZero ? " is-zero" : ""}${
                    day.hasPlatinum ? " is-plat" : ""
                  }${isSelected ? " selected" : ""}`}
                  aria-label={`${day.dayOfWeekShort} ${day.dayMonth}: ${day.roundedHours} horas`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDay(di, day)}
                >
                  <div className="bar-crown">
                    {!isZero ? (
                      <div className={`icon-cluster${isMulti ? " is-multi" : ""}`}>
                        {visibleGames.map((game, gi) => {
                          const palette = getPaletteForGame(game.titleId, gi);
                          return (
                            <GameThumb
                              key={`${day.date}-${game.titleId}`}
                              className="bar-game-icon"
                              src={game.imageUrl}
                              alt={game.name}
                              fallbackBg={palette.fallbackBg}
                              style={{
                                borderColor:
                                  day.hasPlatinum && !isMulti
                                    ? "#facc15"
                                    : palette.border,
                                zIndex: visibleGames.length - gi,
                              }}
                            />
                          );
                        })}
                        {day.games.length > 3 ? (
                          <span className="icon-more-badge">
                            +{day.games.length - 3}
                          </span>
                        ) : null}
                        {day.hasPlatinum ? (
                          <span className="plat-mini-badge" aria-hidden="true">
                            🏆
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <span className="bar-hours tabular">{day.roundedHours}h</span>
                  </div>

                  <div className="bar-rect" style={{ height: `${barHeightPx}px` }}>
                    {!isZero
                      ? day.games.map((game, si) => {
                          const palette = getPaletteForGame(game.titleId, si);
                          return (
                            <div
                              key={`${day.date}-seg-${game.titleId}`}
                              className="bar-segment"
                              style={{
                                flex: `${Math.max(1, game.deltaSeconds)} 1 0%`,
                                background: palette.gradient,
                              }}
                            />
                          );
                        })
                      : null}
                  </div>

                  <div className="bar-day-labels">
                    <span className="bar-dow">{day.dayOfWeekShort}</span>
                    <span className="bar-date mono">{day.dayMonth}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div id="dayDossier" className="day-dossier" aria-live="polite">
          {selectedDay ? (
            selectedDay.totalDeltaSeconds > 0 && selectedDay.games.length > 0 ? (
              <>
                <div className="dossier-top">
                  <div className="dossier-heading">
                    <span className="dossier-kicker mono">
                      {selectedDay.dayOfWeekShort} {selectedDay.dayMonth} ·{" "}
                      {selectedDay.games.length === 1
                        ? "1 jogo"
                        : `${selectedDay.games.length} jogos`}
                    </span>
                    {selectedDay.hasPlatinum ? (
                      <span className="dossier-plat-chip">🏆 Dia de Platina</span>
                    ) : null}
                  </div>
                  <span className="dossier-total-pill mono">
                    Total: {formatDurationPt(selectedDay.totalDeltaSeconds)} ·{" "}
                    {selectedDay.roundedHours} h
                  </span>
                </div>
                <div className="dossier-chips">
                  {selectedDay.games.map((game, idx) => {
                    const palette = getPaletteForGame(game.titleId, idx);
                    return (
                      <div key={game.titleId} className="game-chip">
                        <GameThumb
                          className="game-chip-icon"
                          src={game.imageUrl}
                          alt={game.name}
                          fallbackBg={palette.fallbackBg}
                        />
                        <span
                          className="game-chip-dot"
                          style={{ background: palette.swatch }}
                        />
                        <span className="game-chip-name">{game.name}</span>
                        <span className="game-chip-time mono">
                          {formatDurationPt(game.deltaSeconds)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="dossier-top">
                  <div className="dossier-heading">
                    <span className="dossier-kicker mono">
                      {selectedDay.dayOfWeekShort} {selectedDay.dayMonth} ·{" "}
                      {selectedDay.isTracked ? "Descanso" : "Sem registro"}
                    </span>
                  </div>
                  <span className="dossier-total-pill mono">Total: 0h 00m · 0 h</span>
                </div>
                <div className="dossier-zero">
                  🛋️{" "}
                  {selectedDay.isTracked
                    ? "Sem sessões registradas neste dia — controle recarregando na base."
                    : "Ainda não há snapshot capturado para este dia."}
                </div>
              </>
            )
          ) : (
            <div className="dossier-zero">
              🛋️ Selecione um dia no gráfico para ver os jogos registrados.
            </div>
          )}
        </div>
      </section>

      {/* 4 & 5. MIDDLE 2-COLUMN GRID: RECORDE PESSOAL + COFRE PSN */}
      <section className="middle-grid" aria-label="Recorde pessoal e cofre PSN">
        {/* Left: Wanted Poster */}
        <article className="wanted-poster">
          <div className="poster-ribbon">
            <span className="poster-tag">PROCURADO</span>
            <span className="poster-subtag mono">VIVO OU NO DUALSENSE</span>
          </div>

          <h3 className="poster-title">RECORDE PESSOAL</h3>

          {data.personalRecord ? (
            <div className="poster-body">
              <div className="poster-cover-wrap">
                <GameThumb
                  className="poster-cover"
                  src={data.personalRecord.primaryGameImageUrl}
                  alt={`Capa ${data.personalRecord.primaryGameName}`}
                  fallbackBg="linear-gradient(135deg,#ff2a85,#6d28d9)"
                />
                <span className="poster-star-sticker">★ TOP 1</span>
              </div>

              <div className="poster-stats">
                <div className="poster-record-row">
                  <span className="poster-time tabular">
                    {data.personalRecord.durationFormatted}
                  </span>
                  <span className="poster-hr-badge mono">
                    {data.personalRecord.roundedHours} h
                  </span>
                </div>
                <div className="poster-game">
                  {data.personalRecord.primaryGameName}
                  {data.personalRecord.extraGamesCount > 0
                    ? ` (+${data.personalRecord.extraGamesCount})`
                    : ""}
                </div>
                <div className="poster-meta mono">
                  {data.personalRecord.formattedDate} ·{" "}
                  {data.personalRecord.dayOfWeekShort} ·{" "}
                  {data.personalRecord.primaryGamePlatform}
                </div>
              </div>
            </div>
          ) : (
            <div className="poster-body">
              <div className="poster-stats">
                <div className="poster-game">Cartaz aguardando o primeiro recorde</div>
                <div className="poster-meta">
                  Assim que houver sessões diárias registradas, o maior dia de gameplay aparece em destaque aqui.
                </div>
              </div>
            </div>
          )}

          <div className="poster-reward">
            <strong>Recompensa:</strong> 1 copo de água e descanso no pulso.
          </div>
        </article>

        {/* Right: Cofre PSN */}
        <article className="vault-card">
          <div className="vault-head">
            <h3 className="vault-title">🏆 COFRE PSN DE JAILSON</h3>
            <span className="vault-games-pill mono">
              {formatIntPt(data.vault.totalLibraryGames)} jogos
            </span>
          </div>

          <div className="trophy-grid">
            <div className="trophy-cell t-level">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#22d3ee" }} />
                Nível
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophyLevel)}
              </span>
            </div>
            <div className="trophy-cell t-plat">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#c084fc" }} />
                Platinas
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophies.platinum)}
              </span>
            </div>
            <div className="trophy-cell t-gold">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#facc15" }} />
                Ouro
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophies.gold)}
              </span>
            </div>
            <div className="trophy-cell t-silver">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#cbd5e1" }} />
                Prata
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophies.silver)}
              </span>
            </div>
            <div className="trophy-cell t-bronze">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#f97316" }} />
                Bronze
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophies.bronze)}
              </span>
            </div>
            <div className="trophy-cell t-total">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#ff2a85" }} />
                Total
              </span>
              <span className="t-val tabular">
                {formatIntPt(data.vault.trophies.total)}
              </span>
            </div>
          </div>

          <div className="vault-top-list">
            <div className="vault-mini-label">MAIS JOGADOS NO COFRE</div>
            {data.vault.mostPlayedGames.slice(0, 2).map((game, idx) => (
              <div key={game.titleId} className="vault-game-row">
                <div className="vault-game-left">
                  <GameThumb
                    className="vault-game-icon"
                    src={game.imageUrl}
                    alt={game.name}
                    fallbackBg={idx === 0 ? "#be185d" : "#1d4ed8"}
                  />
                  <div className="vault-game-meta">
                    <div className="vault-game-name">{game.name}</div>
                    <div className="vault-game-plat mono">
                      {game.platformLabel} · {game.titleId}
                    </div>
                  </div>
                </div>
                <span className="vault-game-hours tabular">{game.hoursFormatted}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* 6 & 7. BOTTOM 2-COLUMN GRID: TERMÔMETRO + TOUCH GRASS METER */}
      <section className="bottom-grid" aria-label="Indicadores de sessão e bem-estar">
        {/* Left: Termômetro do Sofá */}
        <article className="chair-card" id="chairCard" data-tier={chair.tier}>
          <div className="meter-head">
            <h3 className="meter-title">🌡️ Termômetro do Sofá</h3>
            <span id="chairRefChip" className="chair-ref-chip mono">
              {chairRefLabel}
            </span>
          </div>
          <div>
            <div
              id="chairBig"
              className="chair-big tabular"
              style={{ color: chairStyle.numColor }}
            >
              {chair.headline}
            </div>
            <div id="chairStatus" className="chair-status">
              {chair.status}
            </div>
          </div>
          <div>
            <div className="chair-track" aria-hidden="true">
              <div
                id="chairFill"
                className="chair-fill"
                style={{
                  width: `${chair.pct}%`,
                  background: chairStyle.fillGrad,
                  boxShadow: chairStyle.glow,
                }}
              />
            </div>
            <div className="chair-scale mono">
              <span>Frio</span>
              <span>Morno</span>
              <span>Pelando 🔥</span>
            </div>
          </div>
        </article>

        {/* Right: Touch Grass Meter */}
        <article className="grass-card" id="grassCard">
          <div className="meter-head">
            <h3 className="meter-title">🌱 Touch Grass Meter™</h3>
            <span
              id="grassBadge"
              className="grass-badge"
              style={{ borderColor: grassBorderColor }}
            >
              {touchGrass.badge}
            </span>
          </div>
          <div className="grass-score-row">
            <div>
              <div id="grassPct" className="grass-big mono">
                {touchGrass.pct}%
              </div>
            </div>
            <span id="grassWeekTotal" className="grass-week-pill mono">
              Total da semana: {touchGrass.weekDurationFormatted}
            </span>
          </div>
          <div className="grass-track-wrap">
            <div className="grass-track">
              <div
                id="grassThumb"
                className="grass-thumb"
                style={{
                  left: `${touchGrass.pct}%`,
                  borderColor: grassBorderColor,
                }}
              />
            </div>
            <div className="grass-scale mono">
              <span>0% Caverna</span>
              <span>50% Varanda</span>
              <span>100% Parque</span>
            </div>
          </div>
          <div
            id="grassStatus"
            className="grass-status"
            style={{ borderColor: grassBorderColor }}
          >
            {touchGrass.status}
          </div>
        </article>
      </section>

      {/* 8. PLATINAS MAIS RÁPIDAS (TOP 5 SEM AUTO-POP + JOTA-FLASH) */}
      {data.fastestPlatinums.length > 0 ? (
        <section
          className="fastest-card"
          aria-label="Top 5 platinas mais rápidas sem auto-pop"
        >
          <div className="fastest-speedlines" aria-hidden="true" />
          <div className="fastest-layout">
            <div className="fastest-hero-stage">
              <div className="fastest-aura" aria-hidden="true" />
              <img
                src="/api/banner/flash"
                alt="Jotinha em modo Flash"
                className="fastest-flash-img"
              />
            </div>

            <div className="fastest-content">
              <div className="fastest-head">
                <div className="fastest-title-group">
                  <h3 className="fastest-title">⚡ PLATINAS MAIS RÁPIDAS</h3>
                  <span className="fastest-sub">
                    Intervalo do 1º troféu até a platina
                  </span>
                </div>
                <span className="fastest-badge mono">TOP 5 · SEM AUTO-POP</span>
              </div>

              <ol className="fastest-list">
                {data.fastestPlatinums.map((plat) => (
                  <li
                    key={plat.npCommunicationId}
                    className={`fastest-row${plat.rank === 1 ? " is-first" : ""}`}
                  >
                    <span
                      className={`fastest-rank mono rank-${plat.rank}`}
                      aria-label={`Posição ${plat.rank}`}
                    >
                      #{plat.rank}
                    </span>

                    <GameThumb
                      className="fastest-game-icon"
                      src={plat.imageUrl}
                      alt={plat.name}
                      fallbackBg={
                        plat.rank === 1
                          ? "linear-gradient(135deg, #dc2626, #f59e0b)"
                          : "#4c1d95"
                      }
                    />

                    <div className="fastest-game-meta">
                      <div className="fastest-game-name">{plat.name}</div>
                      <div className="fastest-game-sub mono">
                        {plat.platform} · {plat.earnedTrophiesCount} troféus
                        {plat.platinumDateFormatted
                          ? ` · ${plat.platinumDateFormatted}`
                          : ""}
                      </div>
                    </div>

                    <span className="fastest-time-pill tabular">
                      {plat.rank === 1 ? "⚡ " : ""}
                      {plat.durationFormatted}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      ) : null}

      {/* 9. PAINEL DO AUTO-POP (MURAL INTERATIVO) */}
      {data.autopopPlatinums.length > 0 ? (
        <section
          className="autopop-card"
          aria-label="Mural do auto pop"
        >
          <div className="autopop-head">
            <div className="autopop-title-group">
              <h3 className="autopop-title">🚨 Mural do auto pop</h3>
              <span className="autopop-sub">
                Mural de platinas com auto-pop · Clique em um jogo para inspecionar
              </span>
            </div>
            <span className="autopop-badge mono">
              {data.autopopPlatinums.length}{" "}
              {data.autopopPlatinums.length === 1 ? "AUTO-POP" : "AUTO-POPS"}
            </span>
          </div>

          <div className="autopop-mural" role="list">
            {data.autopopPlatinums.map((plat, idx) => {
              const isSelected = plat.npCommunicationId === selectedAutopopId;
              const palette = GAME_PALETTE[idx % GAME_PALETTE.length];
              return (
                <button
                  key={plat.npCommunicationId}
                  type="button"
                  role="listitem"
                  className={`autopop-tile${isSelected ? " selected" : ""}`}
                  aria-pressed={isSelected}
                  aria-label={`Ver detalhes do auto-pop de ${plat.name}`}
                  onClick={() =>
                    setSelectedAutopopId((prev) =>
                      prev === plat.npCommunicationId
                        ? null
                        : plat.npCommunicationId
                    )
                  }
                >
                  <div className="autopop-tile-frame">
                    <GameThumb
                      className="autopop-tile-cover"
                      src={plat.imageUrl}
                      alt={plat.name}
                      fallbackBg={palette.fallbackBg}
                    />
                    <span className="autopop-tile-plat mono">
                      {plat.platform.split(",")[0]}
                    </span>
                    {(() => {
                      const tileSpeed = formatAutopopTileSpeedPt(
                        plat.durationSeconds,
                        plat.autopopReason
                      );
                      return tileSpeed ? (
                        <span className="autopop-tile-speed mono">
                          ⚡ {tileSpeed}
                        </span>
                      ) : null;
                    })()}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="autopop-dossier" aria-live="polite">
            {selectedAutopop ? (
              <>
                <div className="autopop-detail">
                  <div className="autopop-detail-left">
                    <GameThumb
                      className="autopop-detail-cover"
                      src={selectedAutopop.imageUrl}
                      alt={selectedAutopop.name}
                      fallbackBg="#6d28d9"
                    />
                    <div className="autopop-detail-title-wrap">
                      <div className="autopop-detail-kicker mono">
                        <span>{selectedAutopop.platform}</span>
                        <span>·</span>
                        <span>{selectedAutopop.earnedTrophiesCount} troféus</span>
                        {!selectedAutopop.platinumEarnedAt ? (
                          <>
                            <span>·</span>
                            <span>sem platina</span>
                          </>
                        ) : null}
                      </div>
                      <h4 className="autopop-detail-name">
                        {selectedAutopop.name}
                      </h4>
                    </div>
                  </div>

                  <div className="autopop-detail-stats">
                    <div className="autopop-stat-box">
                      <span className="autopop-stat-label">Data do Auto-Pop</span>
                      <span className="autopop-stat-val mono">
                        {selectedAutopop.autopopDateFormatted ?? "Indisponível"}
                      </span>
                    </div>
                    <div className="autopop-stat-box is-hours">
                      <span className="autopop-stat-label">Total de Gameplay</span>
                      <span className="autopop-stat-val mono">
                        {selectedAutopop.playDurationFormatted}
                      </span>
                    </div>
                    {formatAutopopReasonPt(
                      selectedAutopop.autopopReason,
                      selectedAutopop.earnedTrophiesCount,
                      selectedAutopop.durationSeconds
                    ) ? (
                      <div className="autopop-stat-box is-reason">
                        <span className="autopop-stat-label">Velocidade</span>
                        <span className="autopop-stat-val">
                          ⚡{" "}
                          {formatAutopopReasonPt(
                            selectedAutopop.autopopReason,
                            selectedAutopop.earnedTrophiesCount,
                            selectedAutopop.durationSeconds
                          )}
                        </span>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="autopop-close-btn"
                      aria-label="Fechar detalhes do jogo"
                      onClick={() => setSelectedAutopopId(null)}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                {selectedAutopop.autopopNote ? (
                  <p className="autopop-note">
                    <strong className="autopop-note-label mono">Nota:</strong>{" "}
                    {selectedAutopop.autopopNote}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="autopop-hint">
                👆 Clique em um jogo no mural para ver o nome, a data do auto-pop, o total de gameplay e a velocidade.
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* 10. CONTADOR DE HORAS DE VIDA */}
      <section className="life-card" aria-label="Contador de horas de vida">
        <div className="life-head">
          <div className="life-title-group">
            <h3 className="life-title">⏳ CONTADOR DE HORAS DE VIDA</h3>
            <span className="life-sub">
              Tempo total de gameplay registrado na biblioteca PSN
            </span>
          </div>
          <span className="life-badge mono">
            {data.lifeCounter.gamesCount} JOGOS
          </span>
        </div>

        <div className="life-big tabular">
          {data.lifeCounter.totalHoursFormatted}
        </div>
        <p className="life-punchline">
          São <strong>{data.lifeCounter.continuousDaysFormatted}</strong>{" "}
          seguidos jogando sem parar —{" "}
          <strong>{data.lifeCounter.continuousYearsFormatted}</strong> de vida
          contínua, ou{" "}
          <strong>{data.lifeCounter.workYearsFormatted}</strong> de trabalho em
          horário comercial. E ontem foram mais{" "}
          <strong>{data.lifeCounter.yesterdayFormatted}</strong>.
        </p>

        <div className="life-grid">
          <div className="life-cell">
            <span className="life-cell-label">Dias contínuos</span>
            <span className="life-cell-val tabular">
              {data.lifeCounter.continuousDaysFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Anos contínuos</span>
            <span className="life-cell-val tabular">
              {data.lifeCounter.continuousYearsFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Anos de trabalho (8h/dia)</span>
            <span className="life-cell-val tabular">
              {data.lifeCounter.workYearsFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Só ontem</span>
            <span className="life-cell-val tabular">
              +{data.lifeCounter.yesterdayFormatted}
            </span>
          </div>
        </div>
      </section>

      {/* 11. CEMITÉRIO DOS DROPADOS */}
      <section className="cemetery-card" aria-label="Cemitério dos dropados">
        <div className="cemetery-head">
          <div className="cemetery-title-group">
            <h3 className="cemetery-title">🪦 CEMITÉRIO DOS DROPADOS</h3>
            <span className="cemetery-sub">
              Abaixo de 100% dos troféus e sem atividade há mais de 30 dias ·
              conferido em {data.cemetery.referenceDateFormatted}
            </span>
          </div>
          <span className="cemetery-badge mono">
            {data.cemetery.totalDropped} SEPULTADOS
          </span>
        </div>

        <p className="cemetery-punchline">
          De {data.cemetery.totalIncomplete} jogos incompletos, só{" "}
          {data.cemetery.activeIncomplete}{" "}
          {data.cemetery.activeIncomplete === 1
            ? "teve atividade"
            : "tiveram atividade"}{" "}
          nos últimos 30 dias. O resto descansa aqui — incluindo{" "}
          {data.cemetery.oneTrophyAway} que faltava{" "}
          {data.cemetery.oneTrophyAway === 1
            ? "só 1 troféu"
            : "só 1 troféu em cada um"}
          .
        </p>

        <div className="cemetery-grid" role="list">
          {data.cemetery.games.slice(0, cemeteryVisible).map((game) => (
            <article
              key={game.npCommunicationId}
              className="tombstone"
              role="listitem"
            >
              <div className="tombstone-frame">
                <GameThumb
                  className="tombstone-cover"
                  src={game.imageUrl}
                  alt={game.name}
                  fallbackBg="#312e4a"
                />
                <span className="tombstone-progress mono">
                  {game.progress}%
                </span>
                <span className="tombstone-plat mono">
                  {game.platform.split(",")[0]}
                </span>
              </div>
              <div className="tombstone-name">{game.name}</div>
              <div className="tombstone-meta mono">
                {game.earnedTrophies}/{game.definedTrophies} troféus · faltam{" "}
                {game.missingTrophies}
              </div>
              <div className="tombstone-epitaph">
                † abandonado {game.abandonedLabel} ·{" "}
                {game.lastActivityDateFormatted}
              </div>
            </article>
          ))}
        </div>

        {cemeteryVisible < data.cemetery.games.length ? (
          <button
            type="button"
            className="cemetery-more-btn"
            onClick={() =>
              setCemeteryVisible((prev) =>
                Math.min(prev + 48, data.cemetery.games.length)
              )
            }
          >
            Exumar mais lápides ({data.cemetery.games.length - cemeteryVisible}{" "}
            restantes)
          </button>
        ) : null}
      </section>

      {/* FOOTER */}
      <footer className="footer-bar">
        <span>
          <strong>Jotinha Tracker</strong> · PSN{" "}
          <span className="mono">{data.onlineId}</span> (
          <span className="mono">{data.accountId}</span>)
        </span>
        <span className="mono">Dados sincronizados diariamente via PSN</span>
      </footer>
    </div>
  );
}
