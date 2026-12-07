"use client";

import { useState } from "react";

const FALA_BR = "https://falabr.cgu.gov.br/publico/RJ/Resende/Manifestacao/RegistrarManifestacao";

export function PedidoLai({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState<"ok" | "erro" | null>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("ok");
    } catch {
      setCopiado("erro");
    }
  }

  return (
    <div>
      <label htmlFor="lai" className="small muted">
        Texto do pedido (dá pra editar antes de copiar)
      </label>
      <textarea id="lai" className="lai" defaultValue={texto} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem", alignItems: "center" }}>
        <button type="button" className="btn btn-primary" onClick={copiar}>
          Copiar pedido
        </button>
        <a className="btn" href={FALA_BR} target="_blank" rel="noopener noreferrer">
          Abrir o Fala.BR de Resende
        </a>
        <span className="small muted" role="status" aria-live="polite">
          {copiado === "ok" ? "Copiado." : copiado === "erro" ? "Não deu pra copiar automaticamente: selecione o texto e copie." : ""}
        </span>
      </div>
    </div>
  );
}
