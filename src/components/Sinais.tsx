"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Sinal } from "@/lib/risk";

// mesma conta de lib/risk (que é código de servidor)
const fatorValor = (v: number | null) => 1 + Math.log10(Math.max(v ?? 0, 10_000) / 10_000);

/** Evento que o Raio-X dispara quando acha sinais na empresa. */
export const EVENTO_SINAIS = "raiox:sinais";

function Item({ s }: { s: Sinal }) {
  return (
    <li className={s.peso >= 2 ? "" : "low"}>
      <strong>{s.titulo}</strong>
      <span className="small">{s.detalhe}</span>
      {s.pergunta && (
        <span className="small muted pergunta">
          <em>Pergunta pra fazer:</em> {s.pergunta}
        </span>
      )}
    </li>
  );
}

export function Sinais({ sinais, pontos, valor }: { sinais: Sinal[]; pontos: number; valor: number | null }) {
  const [extras, setExtras] = useState<Sinal[] | null>(null);

  useEffect(() => {
    const on = (e: Event) => setExtras((e as CustomEvent<Sinal[]>).detail);
    window.addEventListener(EVENTO_SINAIS, on);
    return () => window.removeEventListener(EVENTO_SINAIS, on);
  }, []);

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
        <span className={`stamp${pontos ? "" : " zero"}`}>{pontos.toLocaleString("pt-BR")}</span>
        <span className="small muted">pontos de atenção nos dados do TCE-RJ</span>
      </div>
      {sinais.length > 0 && (
        <p className="small muted" style={{ marginTop: "-0.5rem" }}>
          Soma dos pesos {sinais.reduce((t, x) => t + x.peso, 0).toLocaleString("pt-BR")} × {fatorValor(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}{" "}
          pelo valor da licitação.
        </p>
      )}
      {extras && extras.length > 0 && (
        <p className="small" style={{ marginTop: "-0.5rem" }}>
          Somando os sinais da empresa:{" "}
          <strong>
            {(Math.round([...sinais, ...extras].reduce((t, x) => t + x.peso, 0) * fatorValor(valor) * 10) / 10).toLocaleString("pt-BR")} pontos
          </strong>
          .
        </p>
      )}
      <h2 id="s-sinais" style={{ fontSize: "1.25rem" }}>
        O que chama atenção
      </h2>
      {sinais.length === 0 ? (
        <p className="muted small">Nos números do TCE-RJ, nada fora do comum.</p>
      ) : (
        <ul className="signals">
          {sinais.map((s) => (
            <Item key={s.id} s={s} />
          ))}
        </ul>
      )}

      <h3 style={{ fontSize: "1.05rem", marginTop: "1.5rem" }}>Na empresa</h3>
      {extras === null ? (
        <p className="small muted" role="status">
          Olhando a Receita e o histórico dela no PNCP…
        </p>
      ) : extras.length === 0 ? (
        <p className="small muted">Cadastro e histórico sem nada fora do comum, ou não deu pra consultar.</p>
      ) : (
        <ul className="signals">
          {extras.map((s) => (
            <Item key={s.id + s.titulo} s={s} />
          ))}
        </ul>
      )}

      <p className="small muted" style={{ marginTop: "1.25rem", marginBottom: 0 }}>
        Barra vermelha pesa mais. Nada aqui prova irregularidade: são perguntas que os dados levantam. <Link href="/sobre">Como é calculado</Link>.
      </p>
    </>
  );
}
