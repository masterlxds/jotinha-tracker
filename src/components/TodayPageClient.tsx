"use client";

import { useEffect, useMemo, useState } from "react";
import {
  computeChairThermometer,
  computeTouchGrass,
  formatDurationPt,
  type DashboardData,
  type DashboardDay,
  type MoodKey,
} from "../dashboard/dashboardShared.js";
import {
  PLATINUM_MESSAGES,
  formatPlatinumMessage,
} from "../dashboard/platinumMessages.js";
import {
  CHAIR_TIER_STYLES,
  GAME_PALETTE,
  GameThumb,
  MOOD_EMOJI,
  formatIntPt,
  type GamePaletteEntry,
} from "./dashboardUi.js";
import PhysicalMediaCountdownCard from "./PhysicalMediaCountdownCard.js";

const NORMAL_MODE_COMMENTS: Record<MoodKey, string> = {
  chill:
    "Ritmo leve em Leonida — só uma voltinha estratégica pra soltar o controle antes de esfriar o café.",
  grind:
    "Foco total no sofá: 14 IAs concordam que 'só mais uma missão' virou expediente completo.",
  marathon:
    "Modo madrugada lendária ativado! Até os NPCs de Vice City foram dormir antes do Jotinha.",
  plat: "Dia dourado na PSN — troféu de platina garantido no cofre!",
};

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

function findInitialSelection(
  data: DashboardData,
  initialDate?: string
): { weekIdx: number; dayIdx: number; inspectedDay: DashboardDay | null } {
  const lastWeekIdx = Math.max(0, data.weeks.length - 1);

  if (initialDate) {
    for (let wi = 0; wi < data.weeks.length; wi++) {
      const di = data.weeks[wi].days.findIndex((d) => d.date === initialDate);
      if (di !== -1) {
        return {
          weekIdx: wi,
          dayIdx: di,
          inspectedDay: data.weeks[wi].days[di],
        };
      }
    }
  }

  const wk = data.weeks[lastWeekIdx];
  return {
    weekIdx: lastWeekIdx,
    dayIdx: wk ? pickDefaultDayIndex(wk.days, data.hero.date) : 0,
    inspectedDay: null,
  };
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

export default function TodayPageClient({
  data,
  initialDate,
}: {
  data: DashboardData;
  initialDate?: string;
}) {
  const initialSelection = useMemo(
    () => findInitialSelection(data, initialDate),
    [data, initialDate]
  );

  const [platMsgIndex, setPlatMsgIndex] = useState<number>(
    data.hero.platinumGain?.initialMessageIndex ?? 0
  );
  const [currentWeekIdx, setCurrentWeekIdx] = useState<number>(
    initialSelection.weekIdx
  );
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(
    initialSelection.dayIdx
  );
  // null on initial load -> Chair Thermometer reflects data.hero.totalDeltaSeconds
  // set when user opens ?date=, clicks any bar, or navigates weeks
  const [inspectedDay, setInspectedDay] = useState<DashboardDay | null>(
    initialSelection.inspectedDay
  );

  useEffect(() => {
    setPlatMsgIndex(data.hero.platinumGain?.initialMessageIndex ?? 0);
  }, [data.hero.platinumGain?.initialMessageIndex, data.hero.mood]);

  useEffect(() => {
    setCurrentWeekIdx(initialSelection.weekIdx);
    setSelectedDayIdx(initialSelection.dayIdx);
    setInspectedDay(initialSelection.inspectedDay);
  }, [initialSelection]);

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

  return (
    <>
      {/* HERO BANNER & PLATINUM CARD */}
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

      {/* BOLETIM SEMANAL */}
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

      {/* TERMÔMETRO + TOUCH GRASS METER */}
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

      {/* CONTAGEM REGRESSIVA: FIM DA MÍDIA FÍSICA */}
      <PhysicalMediaCountdownCard />
    </>
  );
}
