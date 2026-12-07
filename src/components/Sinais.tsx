"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Sinal } from "@/lib/risk";

// mesma conta de lib/risk (que é código de servidor)
const fatorValor = (v: number | null) => 1 + Math.log10(Math.max(v ?? 0, 10_000) / 10_000);

/** Evento que o Raio-X dispara quando acha sinais na empresa. */
export const EVENTO_SINAIS = "raiox:sinais";

/**
 * Régua de peso: 10 tracinhos, cada um vale 0,5 (o peso vai até 5).
 * Tirada da régua de "rating + values" das Morphing Tooltips de Kevin (@keviduk),
 * recent.design/i/e4yk23h.
 */
function Peso({ peso }: { peso: number }) {
  const cheios = Math.round(Math.min(peso, 5) * 2);
  return (
    <span className="peso" role="img" aria-label={`peso ${peso.toLocaleString("pt-BR")} de 5`}>
      <span className="regua" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className={i < cheios ? "on" : undefined} />
        ))}
      </span>
      <span className="mono" aria-hidden="true">
        {peso.toLocaleString("pt-BR")}
      </span>
    </span>
  );
}

function Item({ s }: { s: Sinal }) {
  return (
    <li className={s.peso >= 2 ? "" : "low"}>
      <span className="sinal-cab">
        <strong>{s.titulo}</strong>
        <Peso peso={s.peso} />
      </span>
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
        <details className="small conta">
          <summary>Como chegar nesse número</summary>
          <ol>
            <li>
              Soma os pesos dos sinais: {sinais.map((x) => x.peso.toLocaleString("pt-BR")).join(" + ")} ={" "}
              <strong>{sinais.reduce((t, x) => t + x.peso, 0).toLocaleString("pt-BR")}</strong>.
            </li>
            <li>
              Divide o valor por R$ 10 mil: {(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })} ÷
              10.000 = {Math.max((valor ?? 0) / 10_000, 1).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}.
            </li>
            <li>
              Tira o log na base 10 e soma 1: 1 + log₁₀({Math.max((valor ?? 0) / 10_000, 1).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}) ={" "}
              <strong>{fatorValor(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</strong>. É o fator do valor: cada zero a mais no
              valor soma 1.
            </li>
            <li>
              Multiplica: {sinais.reduce((t, x) => t + x.peso, 0).toLocaleString("pt-BR")} ×{" "}
              {fatorValor(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} = <strong>{pontos.toLocaleString("pt-BR")} pontos</strong>.
            </li>
          </ol>
        </details>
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
        A régua ao lado de cada sinal é o peso dele, de 0 a 5; os grifados pesam 2 ou mais. Nada aqui prova irregularidade: são perguntas que os dados levantam. <Link href="/sobre">Como é calculado</Link>.
      </p>
    </>
  );
}
