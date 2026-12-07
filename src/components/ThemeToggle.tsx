"use client";

import { useEffect, useState } from "react";

/** Texto fixo e aria-pressed: o leitor de tela lê o mesmo que está escrito, e o estado vem do "pressionado". */
export function ThemeToggle() {
  const [escuro, setEscuro] = useState<boolean | null>(null);

  useEffect(() => {
    setEscuro(document.documentElement.dataset.theme === "dark");
  }, []);

  function trocar() {
    const novo = !escuro;
    document.documentElement.dataset.theme = novo ? "dark" : "light";
    try {
      localStorage.setItem("tema", novo ? "dark" : "light");
    } catch {
      /* sem storage, vale só nesta visita */
    }
    setEscuro(novo);
  }

  return (
    <button type="button" onClick={trocar} aria-pressed={!!escuro}>
      Tema escuro
    </button>
  );
}
