"use client";

import { useEffect, useRef } from "react";

export default function ChristmasModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      className="christmas-modal"
      aria-labelledby="christmas-modal-title"
      aria-describedby="christmas-modal-text"
      onClick={(event) => {
        // O conteúdo cobre todo o dialog: clique no próprio elemento = backdrop.
        if (event.target === event.currentTarget) {
          close();
        }
      }}
    >
      <div className="christmas-modal-content">
        <img
          src="/api/banner/natal"
          alt="Personagem ruiva vestida de Mamãe Noel, com gorro e abafador de ruído vermelhos, segurando um presente"
          width={1008}
          height={756}
        />
        <div className="christmas-modal-body">
          <h2 id="christmas-modal-title">
            Feliz Natal! <span aria-hidden="true">🎄</span>
          </h2>
          <p id="christmas-modal-text">
            Que a sua noite tenha mesa cheia e gente querida por perto. Obrigado
            por acompanhar o Jotinha por aqui!
          </p>
          <button
            type="button"
            className="christmas-modal-ok"
            onClick={close}
            autoFocus
          >
            Feliz Natal, Jotinha!
          </button>
        </div>
        <button
          type="button"
          className="christmas-modal-x"
          aria-label="Fechar"
          onClick={close}
        >
          ×
        </button>
      </div>
    </dialog>
  );
}
