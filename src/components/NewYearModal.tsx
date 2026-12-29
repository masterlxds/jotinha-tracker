"use client";

import { useEffect, useRef, useState } from "react";
import FireworksCanvas from "./FireworksCanvas.js";

export default function NewYearModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [salvoToken, setSalvoToken] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="newyear-modal"
      aria-labelledby="newyear-modal-title"
      aria-describedby="newyear-modal-text"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Clique fora da caixa interna = backdrop.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="newyear-modal-content">
        <div className="newyear-stage">
          <img
            className="newyear-mascot-img"
            src="/api/banner/anonovo"
            alt="Jotinha sorrindo e acenando em uma varanda iluminada à noite, segurando um sparkler dourado enquanto fogos de artifício explodem no céu de 2027"
            width={1008}
            height={756}
          />
          <FireworksCanvas
            mode="stage"
            enabled={open}
            interactive
            salvoToken={salvoToken}
            className="newyear-stage-canvas"
          />
          <span className="newyear-year-badge mono" aria-hidden="true">
            ✨ 2026 → 2027 ✨
          </span>
          <span className="newyear-stage-hint mono" aria-hidden="true">
            Clique no céu para soltar fogos 🎆
          </span>
        </div>

        <div className="newyear-modal-body">
          <h2 id="newyear-modal-title">Feliz ano novo!</h2>
          <p id="newyear-modal-text">
            Que 2027 possamos acompanhar ainda mais o jotinha
          </p>
          <div className="newyear-modal-actions">
            <button
              type="button"
              className="newyear-salvo-btn"
              onClick={() => setSalvoToken((prev) => prev + 1)}
            >
              🎆 Soltar mais fogos
            </button>
            <button
              type="button"
              className="newyear-modal-ok"
              onClick={onClose}
              autoFocus
            >
              Bora acompanhar 2027! 🥂
            </button>
          </div>
        </div>

        <button
          type="button"
          className="newyear-modal-x"
          aria-label="Fechar"
          onClick={onClose}
        >
          ×
        </button>
      </div>
    </dialog>
  );
}
