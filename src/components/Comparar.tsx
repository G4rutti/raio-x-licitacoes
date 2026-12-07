"use client";

import { useMemo, useState } from "react";
import type { Comparacao } from "@/lib/comparar";

// mesmo valor de PARECENCA_PADRAO em lib/comparar (o módulo usa código de servidor)
const PARECENCA_PADRAO = 0.38;
import { brl, data } from "@/lib/format";

type Estado = { s: "parado" } | { s: "carregando" } | { s: "erro"; msg: string } | { s: "ok"; d: Comparacao };

function mediana(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function Comparar({ descricao, unitario, excluirCnpj }: { descricao: string; unitario: number | null; excluirCnpj?: string }) {
  const [st, setSt] = useState<Estado>({ s: "parado" });
  const [fora, setFora] = useState<Set<number>>(new Set());

  async function rodar() {
    setSt({ s: "carregando" });
    try {
      const r = await fetch("/api/comparar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ descricao, unitario, excluirCnpj }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`);
      const d = j as Comparacao;
      // começa desmarcando os candidatos menos parecidos; quem lê ajusta
      setFora(new Set(d.candidatos.map((c, i) => (c.similaridade < PARECENCA_PADRAO ? i : -1)).filter((i) => i >= 0)));
      setSt({ s: "ok", d });
    } catch (e) {
      setSt({ s: "erro", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  const resumo = useMemo(() => {
    if (st.s !== "ok") return null;
    const usados = st.d.candidatos.filter((_, i) => !fora.has(i));
    const med = mediana(usados.map((c) => c.unitario));
    return { n: usados.length, med, razao: med && unitario ? unitario / med : null };
  }, [st, fora, unitario]);

  if (st.s === "parado")
    return (
      <button type="button" className="btn" style={{ marginTop: "0.5rem", minHeight: 36 }} onClick={rodar}>
        Comparar com outros órgãos
      </button>
    );

  if (st.s === "carregando")
    return (
      <p className="small muted" role="status" style={{ margin: "0.5rem 0 0" }}>
        Procurando itens parecidos no PNCP. Pode levar até um minuto.
      </p>
    );

  if (st.s === "erro")
    return (
      <div className="small" role="alert" style={{ marginTop: "0.5rem" }}>
        Não deu pra comparar agora: {st.msg}{" "}
        <button type="button" className="btn" style={{ minHeight: 36 }} onClick={rodar}>
          Tentar de novo
        </button>
      </div>
    );

  const d = st.d;
  const meus = new Set(d.item.numeros);
  return (
    <div className="cmp">
      <p className="small muted" style={{ margin: 0 }}>
        Busca no PNCP por <span className="mono">{d.consulta}</span>. Desmarque o que não for o mesmo objeto: a mediana se recalcula. Números que
        não aparecem na especificação de Resende ficam destacados.
      </p>
      {resumo && resumo.n > 0 && resumo.med ? (
        <p className="verdict">
          Mediana de {resumo.n} {resumo.n === 1 ? "item marcado" : "itens marcados"}: {brl(resumo.med, 2)}
          {resumo.razao ? <> · aqui foi {resumo.razao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}× isso</> : null}
        </p>
      ) : (
        <p className="verdict">Nenhum item marcado como comparável.</p>
      )}
      {d.candidatos.length === 0 ? (
        <p className="small" style={{ marginBottom: 0 }}>
          Não achei itens parecidos. Especificações muito específicas raramente têm par exato em outro órgão.
        </p>
      ) : (
        <div className="cmp-grid">
          {d.candidatos.map((c, i) => {
            const off = fora.has(i);
            const idc = `cand-${i}-${c.link.length}`;
            return (
              <div key={i} className={`cand${off ? " off" : ""}`}>
                <input
                  id={idc}
                  type="checkbox"
                  checked={!off}
                  onChange={() =>
                    setFora((f) => {
                      const n = new Set(f);
                      if (n.has(i)) n.delete(i);
                      else n.add(i);
                      return n;
                    })
                  }
                />
                <label htmlFor={idc}>
                  <strong>{c.local || c.orgao}</strong> <span className="muted small">· {c.orgao} · {data(c.data)}</span>
                  {c.escalaDiferente && (
                    <span className="chip hot" style={{ marginLeft: "0.4rem" }}>
                      escala diferente
                    </span>
                  )}
                  <span className="small" style={{ display: "block", marginTop: "0.25rem" }}>
                    {c.descricao.length > 320 ? c.descricao.slice(0, 320) + "…" : c.descricao}
                  </span>
                  {c.numeros.length > 0 && (
                    <span className="nums">
                      {c.numeros.map((n) => (
                        <span key={n} className={meus.has(n) ? "" : "diff"}>
                          {n}
                        </span>
                      ))}
                    </span>
                  )}
                </label>
                <span style={{ textAlign: "right" }}>
                  <strong>{brl(c.unitario, 2)}</strong>
                  <span className="small muted" style={{ display: "block" }}>
                    {c.homologado ? "homologado" : "estimado"} · {c.unidade.toLowerCase()}
                  </span>
                  <a className="small" href={c.link} target="_blank" rel="noopener noreferrer">
                    ver no PNCP
                  </a>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
