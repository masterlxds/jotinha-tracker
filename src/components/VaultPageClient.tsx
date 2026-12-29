"use client";

import type {
  DashboardLifeCounter,
  DashboardPersonalRecord,
  DashboardVault,
} from "../dashboard/dashboardShared.js";
import { GameThumb, formatIntPt } from "./dashboardUi.js";

export default function VaultPageClient({
  personalRecord,
  vault,
  lifeCounter,
}: {
  personalRecord: DashboardPersonalRecord | null;
  vault: DashboardVault;
  lifeCounter: DashboardLifeCounter;
}) {
  return (
    <>
      {/* RECORDE PESSOAL + COFRE PSN */}
      <section className="middle-grid" aria-label="Recorde pessoal e cofre PSN">
        {/* Left: Wanted Poster */}
        <article className="wanted-poster">
          <div className="poster-ribbon">
            <span className="poster-tag">PROCURADO</span>
            <span className="poster-subtag mono">VIVO OU NO DUALSENSE</span>
          </div>

          <h3 className="poster-title">RECORDE PESSOAL</h3>

          {personalRecord ? (
            <div className="poster-body">
              <div className="poster-cover-wrap">
                <GameThumb
                  className="poster-cover"
                  src={personalRecord.primaryGameImageUrl}
                  alt={`Capa ${personalRecord.primaryGameName}`}
                  fallbackBg="linear-gradient(135deg,#ff2a85,#6d28d9)"
                />
                <span className="poster-star-sticker">★ TOP 1</span>
              </div>

              <div className="poster-stats">
                <div className="poster-record-row">
                  <span className="poster-time tabular">
                    {personalRecord.durationFormatted}
                  </span>
                  <span className="poster-hr-badge mono">
                    {personalRecord.roundedHours} h
                  </span>
                </div>
                <div className="poster-game">
                  {personalRecord.primaryGameName}
                  {personalRecord.extraGamesCount > 0
                    ? ` (+${personalRecord.extraGamesCount})`
                    : ""}
                </div>
                <div className="poster-meta mono">
                  {personalRecord.formattedDate} ·{" "}
                  {personalRecord.dayOfWeekShort} ·{" "}
                  {personalRecord.primaryGamePlatform}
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
              {formatIntPt(vault.totalLibraryGames)} jogos
            </span>
          </div>

          <div className="trophy-grid">
            <div className="trophy-cell t-level">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#22d3ee" }} />
                Nível
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophyLevel)}
              </span>
            </div>
            <div className="trophy-cell t-plat">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#c084fc" }} />
                Platinas
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophies.platinum)}
              </span>
            </div>
            <div className="trophy-cell t-gold">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#facc15" }} />
                Ouro
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophies.gold)}
              </span>
            </div>
            <div className="trophy-cell t-silver">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#cbd5e1" }} />
                Prata
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophies.silver)}
              </span>
            </div>
            <div className="trophy-cell t-bronze">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#f97316" }} />
                Bronze
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophies.bronze)}
              </span>
            </div>
            <div className="trophy-cell t-total">
              <span className="t-label">
                <span className="t-dot" style={{ background: "#ff2a85" }} />
                Total
              </span>
              <span className="t-val tabular">
                {formatIntPt(vault.trophies.total)}
              </span>
            </div>
          </div>

          <div className="vault-top-list">
            <div className="vault-mini-label">MAIS JOGADOS NO COFRE</div>
            {vault.mostPlayedGames.slice(0, 2).map((game, idx) => (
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

      {/* CONTADOR DE HORAS DE VIDA */}
      <section className="life-card" aria-label="Contador de horas de vida">
        <div className="life-head">
          <div className="life-title-group">
            <h3 className="life-title">⏳ CONTADOR DE HORAS DE VIDA</h3>
            <span className="life-sub">
              Tempo total de gameplay registrado na biblioteca PSN
            </span>
          </div>
          <span className="life-badge mono">
            {lifeCounter.gamesCount} JOGOS
          </span>
        </div>

        <div className="life-big tabular">
          {lifeCounter.totalHoursFormatted}
        </div>
        <p className="life-punchline">
          São <strong>{lifeCounter.continuousDaysFormatted}</strong>{" "}
          seguidos jogando sem parar —{" "}
          <strong>{lifeCounter.continuousYearsFormatted}</strong> de vida
          contínua, ou{" "}
          <strong>{lifeCounter.workYearsFormatted}</strong> de trabalho em
          horário comercial. E ontem foram mais{" "}
          <strong>{lifeCounter.yesterdayFormatted}</strong>.
        </p>

        <div className="life-grid">
          <div className="life-cell">
            <span className="life-cell-label">Dias contínuos</span>
            <span className="life-cell-val tabular">
              {lifeCounter.continuousDaysFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Anos contínuos</span>
            <span className="life-cell-val tabular">
              {lifeCounter.continuousYearsFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Anos de trabalho (8h/dia)</span>
            <span className="life-cell-val tabular">
              {lifeCounter.workYearsFormatted}
            </span>
          </div>
          <div className="life-cell">
            <span className="life-cell-label">Só ontem</span>
            <span className="life-cell-val tabular">
              +{lifeCounter.yesterdayFormatted}
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
