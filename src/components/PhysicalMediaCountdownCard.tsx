"use client";

import { useEffect, useState } from "react";
import {
  computePhysicalMediaCountdown,
  padCountdownUnit,
  type PhysicalMediaCountdown,
} from "../dashboard/physicalMediaCountdown.js";

export default function PhysicalMediaCountdownCard() {
  const [countdown, setCountdown] = useState<PhysicalMediaCountdown | null>(null);

  useEffect(() => {
    const update = () => {
      setCountdown(computePhysicalMediaCountdown(Date.now()));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isFinished = countdown?.isFinished ?? false;
  const daysDisplay = countdown ? padCountdownUnit(countdown.days) : "--";
  const hoursDisplay = countdown ? padCountdownUnit(countdown.hours) : "--";
  const minutesDisplay = countdown ? padCountdownUnit(countdown.minutes) : "--";
  const secondsDisplay = countdown ? padCountdownUnit(countdown.seconds) : "--";
  const progressPct = countdown?.progressPct ?? 0;
  const progressLabel = countdown?.progressLabel ?? "--%";

  return (
    <section
      id="physicalMediaCard"
      className={`bento-card physical-media-card${isFinished ? " is-finished" : ""}`}
      aria-label="Contagem regressiva para o fim da mídia física"
    >
      <div className="physical-media-head">
        <div className="physical-media-title-group">
          <h3 className="physical-media-title">
            <span
              className={`physical-media-disc${isFinished ? " is-stopped" : ""}`}
              aria-hidden="true"
            >
              💿
            </span>
            FIM DA MÍDIA FÍSICA
          </h3>
          <span className="physical-media-sub">
            {isFinished
              ? "O prazo chegou em 01/01/2028 (00:00 BRT) — agora é oficialmente só digital."
              : "Contagem regressiva até 01/01/2028 (00:00 BRT) — aproveite enquanto ainda existe caixinha na estante."}
          </span>
        </div>
        <span className="physical-media-badge mono">
          {isFinished ? "💾 ERA DIGITAL" : "⏳ 01/01/2028"}
        </span>
      </div>

      <div
        className="physical-media-grid"
        role="timer"
        aria-live="off"
        aria-atomic="true"
      >
        <div className="physical-media-unit">
          <span className="physical-media-value mono">{daysDisplay}</span>
          <span className="physical-media-label">
            {countdown?.days === 1 ? "Dia" : "Dias"}
          </span>
        </div>
        <div className="physical-media-unit">
          <span className="physical-media-value mono">{hoursDisplay}</span>
          <span className="physical-media-label">
            {countdown?.hours === 1 ? "Hora" : "Horas"}
          </span>
        </div>
        <div className="physical-media-unit">
          <span className="physical-media-value mono">{minutesDisplay}</span>
          <span className="physical-media-label">
            {countdown?.minutes === 1 ? "Minuto" : "Minutos"}
          </span>
        </div>
        <div className="physical-media-unit">
          <span className="physical-media-value mono">{secondsDisplay}</span>
          <span className="physical-media-label">
            {countdown?.seconds === 1 ? "Segundo" : "Segundos"}
          </span>
        </div>
      </div>

      <div className="physical-media-progress">
        <div className="physical-media-progress-meta mono">
          <span>Ano final da mídia física</span>
          <span>{progressLabel} concluído</span>
        </div>
        <div className="physical-media-track" aria-hidden="true">
          <div
            className="physical-media-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="physical-media-scale mono">
          <span>01/01/2027</span>
          <span>Adeus, leitor de disco</span>
          <span>01/01/2028</span>
        </div>
      </div>

      <p className="physical-media-note">
        {isFinished
          ? "O contador zerou em 01/01/2028: o disco deu seu último giro e entrou para a história."
          : "Guarde seus discos com carinho: depois dessa data, só licença digital, nuvem e saudade do cheirinho de manual novo."}
      </p>
    </section>
  );
}
