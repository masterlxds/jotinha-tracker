"use client";

import { useState } from "react";
import type { DashboardCemetery } from "../dashboard/dashboardShared.js";
import { GameThumb } from "./dashboardUi.js";

export default function CemeteryPageClient({
  cemetery,
}: {
  cemetery: DashboardCemetery;
}) {
  const [cemeteryVisible, setCemeteryVisible] = useState(24);

  return (
    <section className="cemetery-card" aria-label="Cemitério dos dropados">
      <div className="cemetery-head">
        <div className="cemetery-title-group">
          <h3 className="cemetery-title">🪦 CEMITÉRIO DOS DROPADOS</h3>
          <span className="cemetery-sub">
            Abaixo de 100% dos troféus e sem atividade há mais de 30 dias ·
            conferido em {cemetery.referenceDateFormatted}
          </span>
        </div>
        <span className="cemetery-badge mono">
          {cemetery.totalDropped} SEPULTADOS
        </span>
      </div>

      <p className="cemetery-punchline">
        De {cemetery.totalIncomplete} jogos incompletos, só{" "}
        {cemetery.activeIncomplete}{" "}
        {cemetery.activeIncomplete === 1
          ? "teve atividade"
          : "tiveram atividade"}{" "}
        nos últimos 30 dias. O resto descansa aqui — incluindo{" "}
        {cemetery.oneTrophyAway} que faltava{" "}
        {cemetery.oneTrophyAway === 1
          ? "só 1 troféu"
          : "só 1 troféu em cada um"}
        .
      </p>

      <div className="cemetery-grid" role="list">
        {cemetery.games.slice(0, cemeteryVisible).map((game) => (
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
              <span className="tombstone-progress mono">{game.progress}%</span>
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

      {cemeteryVisible < cemetery.games.length ? (
        <button
          type="button"
          className="cemetery-more-btn"
          onClick={() =>
            setCemeteryVisible((prev) =>
              Math.min(prev + 48, cemetery.games.length)
            )
          }
        >
          Exumar mais lápides ({cemetery.games.length - cemeteryVisible}{" "}
          restantes)
        </button>
      ) : null}
    </section>
  );
}
