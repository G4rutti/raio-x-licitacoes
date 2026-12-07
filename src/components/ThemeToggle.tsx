"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [tema, setTema] = useState<"light" | "dark" | null>(null);

  useEffect(() => {
    setTema(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function trocar() {
    const novo = tema === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = novo;
    try {
      localStorage.setItem("tema", novo);
    } catch {
      /* sem storage, vale só nesta visita */
    }
    setTema(novo);
  }

  return (
    <button type="button" className="btn" onClick={trocar} aria-pressed={tema === "dark"} aria-label="Tema escuro">
      {tema === "dark" ? "Tema claro" : "Tema escuro"}
    </button>
  );
}
