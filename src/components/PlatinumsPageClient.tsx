"use client";

import { useMemo, useState } from "react";
import {
  formatAutopopReasonPt,
  formatAutopopTileSpeedPt,
  type DashboardAutopopPlatinum,
  type DashboardFastestPlatinum,
} from "../dashboard/dashboardShared.js";
import { GAME_PALETTE, GameThumb } from "./dashboardUi.js";

export default function PlatinumsPageClient({
  fastestPlatinums,
  autopopPlatinums,
}: {
  fastestPlatinums: DashboardFastestPlatinum[];
  autopopPlatinums: DashboardAutopopPlatinum[];
}) {
  const [selectedAutopopId, setSelectedAutopopId] = useState<string | null>(null);
  const selectedAutopop = useMemo(
    () =>
      autopopPlatinums.find(
        (item) => item.npCommunicationId === selectedAutopopId
      ) ?? null,
    [autopopPlatinums, selectedAutopopId]
  );

  if (fastestPlatinums.length === 0 && autopopPlatinums.length === 0) {
    return (
      <section className="bento-card empty-page-card" aria-label="Platinas">
        <h3>⚡ Platinas & Mural do Auto-Pop</h3>
        <p>
          Ainda não há registros de timestamps de platinas carregados em{" "}
          <span className="mono">data/platinums/</span>.
        </p>
      </section>
    );
  }

  return (
    <>
      {/* PLATINAS MAIS RÁPIDAS (TOP 5 SEM AUTO-POP + JOTA-FLASH) */}
      {fastestPlatinums.length > 0 ? (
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
                {fastestPlatinums.map((plat) => (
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

      {/* PAINEL DO AUTO-POP (MURAL INTERATIVO) */}
      {autopopPlatinums.length > 0 ? (
        <section className="autopop-card" aria-label="Mural do auto pop">
          <div className="autopop-head">
            <div className="autopop-title-group">
              <h3 className="autopop-title">🚨 Mural do auto pop</h3>
              <span className="autopop-sub">
                Mural de platinas com auto-pop · Clique em um jogo para inspecionar
              </span>
            </div>
            <span className="autopop-badge mono">
              {autopopPlatinums.length}{" "}
              {autopopPlatinums.length === 1 ? "AUTO-POP" : "AUTO-POPS"}
            </span>
          </div>

          <div className="autopop-mural" role="list">
            {autopopPlatinums.map((plat, idx) => {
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
    </>
  );
}
