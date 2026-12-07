"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Retícula: uma bolinha por licitação, como o ponto de uma impressão em
 * meio-tom. Tamanho = valor (escala logarítmica, R$ 1 mil a R$ 100 mi);
 * preenchida = só uma empresa disputou; vazada = houve disputa.
 * Ordem: do maior valor para o menor, para o olho achar onde está o dinheiro.
 * Passando o mouse, uma ficha mostra qual licitação é; clicando, abre o Raio-X
 * (a mesma lista está em /licitacoes, com teclado e leitor de tela).
 * A ficha segue as "Morphing Tooltips" de Kevin (@keviduk), recent.design/i/e4yk23h.
 */
export type Ponto = { valor: number; sozinha: boolean; id?: string; titulo?: string; meta?: string };

const raio = (v: number) => {
  const t = Math.min(1, Math.max(0, (Math.log10(Math.max(v, 1)) - 3) / 5));
  return 1.9 + t * 2.9;
};

const brl = (v: number) =>
  v >= 1e6
    ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
    : v >= 1e3
      ? `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`
      : `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;

export function Reticula({ pontos, colunas = 32, rotulo }: { pontos: Ponto[]; colunas?: number; rotulo: string }) {
  const router = useRouter();
  const [foco, setFoco] = useState<number | null>(null);
  const ordenados = [...pontos].sort((a, b) => b.valor - a.valor);
  const passo = 10.5;
  const linhas = Math.ceil(ordenados.length / colunas);
  const w = colunas * passo;
  const h = linhas * passo;
  const sozinhas = ordenados.filter((p) => p.sozinha).length;
  const cx = (i: number) => Math.round(((i % colunas) * passo + passo / 2) * 10) / 10;
  const cy = (i: number) => Math.round((Math.floor(i / colunas) * passo + passo / 2) * 10) / 10;
  const interativo = ordenados.some((p) => p.titulo);
  const atual = foco !== null ? ordenados[foco] : null;

  const alvo = (e: React.PointerEvent | React.MouseEvent) => {
    const i = (e.target as Element).getAttribute?.("data-i");
    return i === null || i === undefined ? null : Number(i);
  };

  return (
    <figure className="reticula">
      <div className="reticula-area">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label={rotulo}
          onPointerOver={interativo ? (e) => setFoco(alvo(e)) : undefined}
          onPointerLeave={interativo ? () => setFoco(null) : undefined}
          onClick={
            interativo
              ? (e) => {
                  const i = alvo(e);
                  const id = i !== null ? ordenados[i]?.id : undefined;
                  if (id) router.push(`/licitacao/${id}`);
                }
              : undefined
          }
          className={interativo ? "vivo" : undefined}
        >
          {ordenados.map((p, i) => (
            <circle
              key={i}
              data-i={interativo ? i : undefined}
              cx={cx(i)}
              cy={cy(i)}
              r={Math.round(raio(p.valor) * 10) / 10}
              className={`${p.sozinha ? "on" : "off"}${foco === i ? " foco" : ""}`}
            />
          ))}
        </svg>
        {atual?.titulo && foco !== null && (
          <div
            className={`ficha${cy(foco) / h < 0.35 ? " baixo" : ""}${cx(foco) / w < 0.2 ? " esq" : cx(foco) / w > 0.8 ? " dir" : ""}`}
            style={{ left: `${(cx(foco) / w) * 100}%`, top: `${(cy(foco) / h) * 100}%` }}
            aria-hidden="true"
          >
            <span className="ficha-titulo">{atual.titulo}</span>
            <span className="ficha-linha">
              <span>Valor</span>
              <span className="v">{brl(atual.valor)}</span>
            </span>
            <span className="ficha-linha">
              <span>Disputa</span>
              <span className="v">{atual.sozinha ? "uma empresa só" : "teve ou não informado"}</span>
            </span>
            {atual.meta && <span className="ficha-meta">{atual.meta}</span>}
          </div>
        )}
      </div>
      <figcaption>
        <span className="leg">
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="5" className="on" />
          </svg>
          só uma empresa disputou ({sozinhas.toLocaleString("pt-BR")})
        </span>
        <span className="leg">
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="4.5" className="off" />
          </svg>
          teve disputa ou não informado ({(ordenados.length - sozinhas).toLocaleString("pt-BR")})
        </span>
        <span>
          Cada ponto é uma licitação; o tamanho é o valor. Do maior para o menor.
          {interativo && " Passe o mouse para ver qual é e clique para abrir."}
        </span>
      </figcaption>
    </figure>
  );
}
